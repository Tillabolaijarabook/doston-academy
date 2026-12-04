/**
 * UCELL USHLANMA TIZIMI — BITTA FAYL (Kod.gs + O'rnatish.gs birlashtirilgan)
 * Apps Script'da shu fayl bo'lsin (bir martalik ko'chirish uchun BirMartalik_Kochirish.gs vaqtincha yonida turishi mumkin).
 *
 * Varaqlar:
 *   🔔 Ogohlantirishlar — bo'shagan (bazada yo'q) xodimlarning hali faol raqamlari
 *   Raqamlar            — asosiy baza: raqam, egasi, tarif, sanalar
 *   Tarif tarixi        — tarif summasi o'zgargan sanalar (kun bo'yicha hisob uchun)
 *   Egalar tarixi       — raqam egasi almashgan sanalar (o'tgan oy qo'shimchasi eski egasidan ushlanadi)
 *   Tariflar            — tarif nomi → oylik narx (yangi raqam qo'shilganda summa avtomatik)
 *   Fakturalar          — Ucell fakturalari havolalari; B ustuni "Hisob davri" = qaysi oyning fakturasi (YYYY-MM)
 *   Xodimlar bazasi     — ishchilar / o'qituvchilar ro'yxatlari havolalari
 *   Ushlanma arxivi     — har oy kimdan qancha ushlangani (keyingi oylar tuzatishi uchun)
 *   Ushlanma YYYY-MM    — xodimlar bo'yicha yakuniy ushlanma (skript yaratadi)
 *   Tafsilot YYYY-MM    — raqamlar bo'yicha tafsilot va tekshiruv (skript yaratadi)
 *
 * Hisob qoidasi (M oy uchun):
 *   Ushlanma = M oyning bazaviy to'lovi + (M-1 oy fakturasidagi ИТОГО − M-1 oy bazaviy to'lovi) + o'tgan oylar tuzatishi
 *   - Yangi ulangan raqam: ulangan oyida kun bo'yicha (ulangan kundan oy oxirigacha).
 *   - Tarif o'zgarsa: o'zgargan kungacha eski summa, o'zgargan kundan yangi summa, kun bo'yicha.
 *   - O'chirilgan oyida: to'liq oy olinadi. Keyingi oydan bazaviy to'lov yo'q.
 *   - Fakturadagi ИТОГО qanday bo'lsa shunday olinadi. Chegirma (Скидки) ustuniga qaralmaydi — u buxgalteriya ulushi.
 *   - Qo'shimcha manfiy chiqsa 0 deb olinadi.
 *   - O'tgan oylar tuzatishi: oxirgi TUZATISH_OYLAR oy ichida ushlangan bazaviy bilan hozir qayta hisoblangan
 *     bazaviy farqi (tarif orqaga sanadan o'zgartirilsa, Ushlanmasin qo'yilsa, egasi keyin aniqlansa va h.k.).
 */

// ====================== SOZLAMALAR ======================
var KOD_VERSIYA = 6;
var TUZATISH_OYLAR = 6; // necha oy orqaga tuzatiladi

var SH = {
  BELL: '🔔 Ogohlantirishlar',
  NUM: 'Raqamlar',
  HIST: 'Tarif tarixi',
  EGA: 'Egalar tarixi',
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
var EGA_HEADERS = ['Raqam', 'Eski egasi', 'Yangi egasi', "O'zgargan sana", 'Kiritilgan', 'Izoh'];
var INV_HEADERS = ['Faktura havolasi', 'Hisob davri (YYYY-MM)', 'Raqamlar soni', 'Jami ИТОГО', 'Holat'];
var BASE_HEADERS = ['Baza nomi', 'Havola (Google Sheets)', 'Holat'];
var SERV_HEADERS = ['Raqam', 'Xizmat', 'Oylik summa', 'Boshlanish sanasi', 'Necha oy', 'Tugash oyi', 'Kiritilgan', 'Izoh'];
var USHL_HEADERS = ['Raqam', 'Ushlanmasin (shu kundan)', 'Qayta ochilgan (shu kundan hisob)', 'Sabab'];
// 'Qaysi oy uchun' — faqat "tuz" qatorlarida: tuzatish qaysi oyga tegishli
var ARXIV_HEADERS = ['Oy', 'Tur', 'Raqam', 'FIO', 'Bazaviy', "Qo'shimcha", 'Tuzatish', 'Jami', 'Hisoblangan', 'Qaysi oy uchun'];

// Standart Ucell tariflari (o'rnatishda Tariflar varag'i bo'sh bo'lsa yoziladi; keyin jadvalda o'zgartiriladi)
var STANDART_TARIFLAR = [
  ['Для Бизнеса 25', 25000], ['Для Бизнеса 35', 35000], ['Для Бизнеса 45', 45000], ['Для Бизнеса 65', 65000],
  ['Для Бизнеса 80', 80000], ['Для Бизнеса 100', 100000], ['For Business 25', 25000], ['For Business 45', 45000],
  ['For Business 150', 150000], ['Voice of Business', 20000], ['Biznes ovozi', 20000], ['M2M Humo', 9500],
  ['Maqsad 50', 50000], ['Maqsad Lite PO', 35000], ['Maqsad Pro PO', 70000], ['Maqsad Max PO', 100000],
  ['Vatanparvar 30', 35000], ['Manager', 30000], ['Smart Business XS', 36000], ['MIB S', 50000],
  ['Internet 1', 35000], ['3 Гига', 25000], ['15 Гига', 50000]
];

// Ucell oylik internet to'plamlari — Tariflar varag'ining D:E ustunlariga yoziladi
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
    .addItem('📄 Yangi faktura havolalarini o\'qish', 'fakturalarniTekshirish')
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

// ====================== YORDAMCHILAR ======================
/** Bir vaqtda ikki jarayon (masalan 07:00 dagi avtomatik tekshiruv va qo'lda hisob) bir-biriga xalaqit bermasin */
function qulf_(fn) {
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) throw new Error('Boshqa jarayon (hisob yoki tekshiruv) ishlayapti. Bir daqiqadan keyin qayta urinib ko\'ring.');
  try { return fn(); } finally { lock.releaseLock(); }
}

/** Varaqda kerakli qatorgacha joy bo'lmasa — qator qo'shadi (aks holda getRange xato beradi) */
function qatorlarYetarli_(sh, oxirgiQator) {
  var m = sh.getMaxRows();
  if (oxirgiQator > m) sh.insertRowsAfter(m, oxirgiQator - m + 50);
}

/** Fakturalar varag'ining B ustuniga davrni MATN sifatida yozadi (aks holda Sheets uni sanaga aylantiradi) */
function davrYoz_(inv, qator, davr) {
  inv.getRange(qator, 2).setNumberFormat('@').setValue(davr);
}

// ====================== SOZLASH ======================
function sozlash() {
  var ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone(TZ);
  if (Session.getScriptTimeZone() !== TZ) {
    SpreadsheetApp.getUi().alert('Diqqat: skript vaqt zonasi ' + Session.getScriptTimeZone() + '.\n' +
      'Apps Script → ⚙️ Loyiha sozlamalari → Vaqt zonasi: (GMT+05:00) Tashkent qilib qo\'ying, aks holda sanalar 1 kunga siljishi mumkin.');
  }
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
  num.getRange(2, C.USHLANMASIN, maxR - 1, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
  num.getRange(2, C.TARIF, maxR - 1, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInRange(ss.getRange("'" + SH.TARIFF + "'!A2:A"), true)
      .setAllowInvalid(true).build());
  num.getRange(2, C.JSHSHIR, maxR - 1, 1).setNumberFormat('@');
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
  if (num.getFilter()) num.getFilter().remove();
  num.getRange(1, 1, maxR, NUM_HEADERS.length).createFilter(); // butun varaq — yangi qatorlar ham filtrga tushadi

  // Tarif tarixi
  var hist = varaqOlish_(ss, SH.HIST, HIST_HEADERS);
  hist.getRange('A2:A').setNumberFormat('@');
  hist.getRange('B2:B').setNumberFormat(SANA_FORMAT);
  hist.getRange('D2:D').setNumberFormat(PUL_FORMAT);
  hist.getRange('F2:F').setNumberFormat(PUL_FORMAT);
  hist.getRange('G2:G').setNumberFormat('dd.mm.yyyy hh:mm');

  // Egalar tarixi
  var ega = varaqOlish_(ss, SH.EGA, EGA_HEADERS);
  ega.getRange('A2:A').setNumberFormat('@');
  ega.getRange('D2:D').setNumberFormat(SANA_FORMAT);
  ega.getRange('E2:E').setNumberFormat('dd.mm.yyyy hh:mm');
  ega.setColumnWidths(2, 2, 260); ega.setColumnWidth(6, 320);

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
  arx.getRange('A2:A').setNumberFormat('@'); arx.getRange('C2:C').setNumberFormat('@');
  arx.getRange('E2:H').setNumberFormat(PUL_FORMAT);
  arx.getRange('I2:I').setNumberFormat('dd.mm.yyyy hh:mm'); arx.getRange('J2:J').setNumberFormat('@');

  // Fakturalar: B ustuni (Hisob davri) MATN bo'lishi shart. Avval sanaga aylanib ketganlarini tuzatamiz.
  var inv = varaqOlish_(ss, SH.INV, INV_HEADERS);
  if (inv.getLastRow() > 1) {
    var bv = inv.getRange(2, 2, inv.getLastRow() - 1, 1).getValues().map(function (r) { return [davrMatn(r[0]) || r[0]]; });
    inv.getRange('B2:B').setNumberFormat('@');
    inv.getRange(2, 2, bv.length, 1).setValues(bv);
  } else inv.getRange('B2:B').setNumberFormat('@');
  inv.setColumnWidth(1, 420); inv.setColumnWidth(2, 130); inv.setColumnWidth(5, 380);
  inv.getRange('D2:D').setNumberFormat(PUL_FORMAT);

  // Xodimlar bazasi
  var base = varaqOlish_(ss, SH.BASE, BASE_HEADERS);
  base.setColumnWidth(1, 260); base.setColumnWidth(2, 420); base.setColumnWidth(3, 420);

  ogohlantirishVaragi_(ss);

  // Kunlik avtomatik tekshiruv (har kuni 07:00 atrofida)
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'bazaniTekshirish') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('bazaniTekshirish').timeBased().everyDays(1).atHour(7).create();

  var ui0 = SpreadsheetApp.getUi();
  if (oxirgiRaqamQatori_(num) < 2) {
    var imp = ui0.alert('Raqamlar varag\'i bo\'sh',
      'Raqamlar va ularning egalarini (xodimlarni) boshqa fayldan hozir ko\'chiramizmi?\n\n' +
      'Manba: avvalgi "Ucell ushlanma" jadvali (hammasi to\'liq ko\'chadi) yoki oddiy ro\'yxat (Nomer / Tarif / FIO).\n' +
      'Manba fayl shu akkauntga kamida "Ko\'ruvchi" huquqi bilan ochiq bo\'lishi kerak.', ui0.ButtonSet.YES_NO);
    if (imp === ui0.Button.YES) { raqamlarniImport(); return; }
  }
  SpreadsheetApp.getUi().alert('Sozlash tugadi ✅\n\n' +
    '1) "' + SH.BASE + '" varag\'idagi bazalar shu akkauntga ochiq bo\'lishi kerak (kamida Ko\'ruvchi).\n' +
    '2) Ucell fakturasini: 📱 Ucell hisob → 📤 Faktura yuklash (Excel) — qaysi oyniki ekanini o\'sha yerda tanlaysiz.\n' +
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

/** Varaqni oladi yoki yaratadi. Sarlavhada yetishmayotgan (bo'sh) ustun nomlarini to'ldiradi. */
function varaqOlish_(ss, nom, headers) {
  var sh = ss.getSheetByName(nom) || ss.insertSheet(nom);
  var h = sh.getRange(1, 1, 1, headers.length);
  var hozir = h.getValues()[0];
  if (!hozir[0]) h.setValues([headers]);
  else hozir.forEach(function (x, i) { if (x === '' || x === null) sh.getRange(1, i + 1).setValue(headers[i]); });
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

/** 🔔 varag'idagi ro'yxatni Raqamlar varag'idan qayta yozadi */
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
    qatorlarYetarli_(sh, 4 + out.length);
    sh.getRange(5, 1, out.length, 1).setNumberFormat('@');
    sh.getRange(5, 1, out.length, 6).setValues(out);
    sh.getRange(5, 4, out.length, 1).setNumberFormat(PUL_FORMAT);
  }
  sh.getRange('B2').setValue(out.length);
  return out.length;
}

// ====================== onEdit: avto summa, tarif tarixi, egalar tarixi, ushlanmasin davrlari ======================
function onEdit(e) {
  var ss = null;
  try {
    var sh = e.range.getSheet();
    if (sh.getName() !== SH.NUM || e.range.getLastRow() < 2) return;
    ss = sh.getParent();
    var r1 = Math.max(2, e.range.getRow()), r2 = e.range.getLastRow(), rn = r2 - r1 + 1;
    var c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
    function ichida(c) { return c >= c1 && c <= c2; }
    var bitta = rn === 1 && c1 === c2;
    var bugun = new Date(); bugun.setHours(0, 0, 0, 0);

    // 1) Tarif yozildi → oylik to'lov Tariflar'dan
    if (ichida(C.TARIF)) {
      var v = sh.getRange(r1, 1, rn, NUM_HEADERS.length).getValues();
      var narxlar = tariflarXaritasi_(ss), sOut = [], tarixQator = [], ozgardi = false, farqli = 0;
      v.forEach(function (r) {
        var tarif = r[C.TARIF - 1], narx = narxlar[tarifKalit(tarif)], eski = r[C.SUMMA - 1];
        if (!tarif || narx === undefined) { sOut.push([eski]); return; }
        if (eski === '' || eski === null) { sOut.push([narx]); ozgardi = true; return; }
        if (Number(eski) === narx) { sOut.push([eski]); return; }
        if (!bitta) { farqli++; sOut.push([eski]); return; } // bir nechta katak: maxsus narxlar ustidan yozilmaydi
        // o'sha tarif qayta yozildi (o'zgarmadi) → maxsus (kelishilgan) summa saqlanadi
        if (e.oldValue !== undefined && tarifKalit(e.oldValue) === tarifKalit(tarif)) { sOut.push([eski]); return; }
        if (!raqamNorm(r[C.RAQAM - 1])) { sOut.push([eski]); return; }
        tarixQator.push([raqamNorm(r[C.RAQAM - 1]), bugun, e.oldValue !== undefined ? e.oldValue : '', Number(eski),
          tarif, narx, new Date(), 'Raqamlar varag\'ida tarif almashtirildi — sanani tekshiring']);
        sOut.push([narx]); ozgardi = true;
      });
      if (ozgardi) sh.getRange(r1, C.SUMMA, rn, 1).setValues(sOut);
      if (tarixQator.length) {
        var hist = ss.getSheetByName(SH.HIST);
        hist.getRange(hist.getLastRow() + 1, 1, tarixQator.length, tarixQator[0].length).setValues(tarixQator);
        ss.toast('Tarif almashtirildi (sana: bugun). Boshqa sanadan bo\'lsa "' + SH.HIST +
          '" varag\'ida tuzating yoki "✏️ Tarif va xizmat" dan foydalaning.', 'Tarif o\'zgardi', 10);
      }
      if (farqli) ss.toast(farqli + ' ta qatorda tarif narxi oylik to\'lovdan farq qiladi. Bir nechta katak birdan o\'zgartirilganda ' +
        'summa avtomatik o\'zgarmaydi — tarif haqiqatan almashgan bo\'lsa "✏️ Tarif va xizmat" orqali kiriting.', 'Tekshiring', 12);
    }

    // 2) Summa qo'lda o'zgartirildi → tarif tarixiga yoziladi
    if (bitta && c1 === C.SUMMA && e.oldValue !== undefined && e.oldValue !== '' && Number(e.oldValue) !== Number(e.value)) {
      var raqam = raqamNorm(sh.getRange(r1, C.RAQAM).getDisplayValue());
      if (raqam) {
        ss.getSheetByName(SH.HIST).appendRow([raqam, bugun, sh.getRange(r1, C.TARIF).getValue(), Number(e.oldValue),
          sh.getRange(r1, C.TARIF).getValue(), Number(e.value), new Date(), 'Raqamlar varag\'ida qo\'lda o\'zgartirildi — sanani tekshiring']);
        ss.toast('Tarif tarixi yozildi (sana: bugun). Boshqa sanadan bo\'lsa "' + SH.HIST + '" varag\'ida tuzating.', 'Summa o\'zgardi', 8);
      }
    } else if (!bitta && ichida(C.SUMMA) && !ichida(C.TARIF)) {
      ss.toast('Bir nechta oylik to\'lov birdan o\'zgartirildi — tarif tarixi YOZILMADI, o\'tgan oylar yangi summa bilan qayta hisoblanishi mumkin. ' +
        'Tarif o\'zgarishini "✏️ Tarif va xizmat" orqali kiriting.', '⚠️ Diqqat', 15);
    }

    // 3) Ushlanmasin ✓ qo'yildi / olindi → davr ochiladi / yopiladi
    if (ichida(C.USHLANMASIN)) ushlanmasinDavrlari_(ss, sh.getRange(r1, 1, rn, NUM_HEADERS.length).getValues(),
      bitta ? String(e.oldValue).toUpperCase() === 'TRUE' : null);

    // 4) Egasi almashtirildi → Egalar tarixi; eski egasining JSHSHIR va bazadagi holati tozalanadi
    if (bitta && c1 === C.FIO) {
      var eskiF = e.oldValue === undefined ? '' : String(e.oldValue).trim();
      var yangiF = e.value === undefined ? '' : String(e.value).trim();
      var rq = raqamNorm(sh.getRange(r1, C.RAQAM).getDisplayValue());
      if (rq && eskiF && ismKalit(eskiF) !== ismKalit(yangiF)) {
        var ega = ss.getSheetByName(SH.EGA) || varaqOlish_(ss, SH.EGA, EGA_HEADERS);
        var er = ega.getLastRow() + 1;
        ega.getRange(er, 1).setNumberFormat('@');
        ega.getRange(er, 1, 1, EGA_HEADERS.length).setValues([[rq, eskiF, yangiF, bugun, new Date(),
          'Raqamlar varag\'ida o\'zgartirildi — sanani tekshiring']]);
        sh.getRange(r1, C.JSHSHIR).setValue('');
        sh.getRange(r1, C.BAZADA).setValue(yangiF ? '' : EGASI_YOQ);
        ss.toast('Egasi almashdi (sana: bugun) — "' + SH.EGA + '" ga yozildi. O\'tgan oy qo\'shimchasi eski egasidan ushlanadi. ' +
          'Bu shunchaki imlo tuzatish bo\'lsa — o\'sha qatorni "' + SH.EGA + '" dan o\'chiring.', 'Egasi o\'zgardi', 12);
      }
    }
    // Egasi yozilsa "Egasi aniqlanmagan" belgisi olinadi
    if (ichida(C.FIO)) {
      var fv = sh.getRange(r1, C.FIO, rn, 1).getValues(), jv = sh.getRange(r1, C.BAZADA, rn, 1).getValues(), oz = false;
      for (var q = 0; q < rn; q++) if (String(fv[q][0]).trim() && jv[q][0] === EGASI_YOQ) { jv[q][0] = ''; oz = true; }
      if (oz) sh.getRange(r1, C.BAZADA, rn, 1).setValues(jv);
    }

    // 5) 🔔 ro'yxati
    if ([C.FIO, C.OCHIR, C.BOSH, C.ISTISNO, C.BAZADA, C.RAQAM].some(ichida)) ogohlantirishniYangilash_(ss);
  } catch (err) {
    console.error('onEdit: ' + (err && err.stack || err));
    try { if (ss) ss.toast('Avtomatik yozishda xato: ' + err.message, '⚠️ Xato', 10); } catch (e2) {}
  }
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
    var start = u.getLastRow() + 1;
    qatorlarYetarli_(u, start + yangi.length);
    u.getRange(start, 1, yangi.length, 1).setNumberFormat('@');
    u.getRange(start, 1, yangi.length, 4).setValues(yangi);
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

function tarifNarxi_(ss, tarif) {
  var x = tariflarXaritasi_(ss)[tarifKalit(tarif)];
  return x === undefined ? null : x;
}

function internetRoyxati_(ss) {
  var tar = ss.getSheetByName(SH.TARIFF);
  return tar && tar.getLastRow() > 1 ? tar.getRange(2, 4, tar.getLastRow() - 1, 2).getValues().filter(function (r) { return r[0]; }) : [];
}

function varaqQatorlari_(ss, nom, ust) {
  var sh = ss.getSheetByName(nom);
  return sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, ust).getValues() : [];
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
    'function toldir(id,L){var s=$(id);if(!s)return;s.innerHTML="";s.add(new Option("",""));L.forEach(function(r){s.add(new Option(r[0],r[0]))})}' +
    'google.script.run.withSuccessHandler(function(t){T=t;toldir("tarif",t.tarif);toldir("xizmat",t.xizmat)}).tariflarRoyxati();' +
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
  var bor = num.getLastRow() > 1 && num.getRange(2, 1, num.getLastRow() - 1, NUM_HEADERS.length).getValues()
    .some(function (r) { return raqamNorm(r[C.RAQAM - 1]) === raqam && !r[C.OCHIR - 1]; });
  if (!bor) return 'Raqam Raqamlar varag\'ida topilmadi (yoki o\'chirilgan)';
  var p = o.xsana.split('-');
  var sana = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  var oylar = Math.max(1, Math.round(Number(o.oylar) || 1));
  var tug = new Date(sana.getFullYear(), sana.getMonth() + oylar - 1, 1);
  var tugOy = Utilities.formatDate(tug, TZ, 'yyyy-MM');
  var serv = ss.getSheetByName(SH.SERV) || varaqOlish_(ss, SH.SERV, SERV_HEADERS);
  var r = serv.getLastRow() + 1;
  qatorlarYetarli_(serv, r);
  serv.getRange(r, 1).setNumberFormat('@'); serv.getRange(r, 6).setNumberFormat('@');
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
    if (!String(o.fio || '').trim()) row[C.BAZADA - 1] = EGASI_YOQ;
    var r = oxirgiRaqamQatori_(num) + 1;
    qatorlarYetarli_(num, r);
    num.getRange(r, C.RAQAM).setNumberFormat('@');
    num.getRange(r, 1, 1, row.length).setValues([row]);
    num.getRange(r, C.USHLANMASIN, 1, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
    ogohlantirishniYangilash_(ss);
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
/** Fakturalar varag'i: [{qator, url, davr ('YYYY-MM' yoki ''), holat}] */
function fakturalarRoyxati_(ss) {
  var inv = ss.getSheetByName(SH.INV);
  if (!inv || inv.getLastRow() < 2) return [];
  return inv.getRange(2, 1, inv.getLastRow() - 1, INV_HEADERS.length).getValues().map(function (r, i) {
    return { qator: i + 2, url: String(r[0] || '').trim(), davr: davrMatn(r[1]), holat: String(r[4] || '') };
  }).filter(function (r) { return r.url; });
}

/**
 * Berilgan davr (YYYY-MM) fakturasini topib o'qiydi. Davr Fakturalar varag'ining B ustunidan olinadi
 * (siz yuklashda tanlagan / qo'lda yozgan oy). B bo'sh bo'lgan havolalar ham o'qib ko'riladi.
 */
function fakturaTop_(ss, davr) {
  var inv = ss.getSheetByName(SH.INV);
  var L = fakturalarRoyxati_(ss);
  var mos = L.filter(function (r) { return r.davr === davr; });
  var topilgan = null;
  if (!mos.length) {
    L.filter(function (r) { return !r.davr; }).forEach(function (r) {
      if (topilgan) return;
      try {
        var f0 = fakturaOqish_(r.url);
        if (f0.yangiUrl) inv.getRange(r.qator, 1).setValue(f0.yangiUrl);
        if (f0.davr) davrYoz_(inv, r.qator, f0.davr);
        if (f0.davr === davr) topilgan = f0;
      } catch (e) {}
    });
    if (!topilgan) return null;
  }
  var f = topilgan;
  if (!f) {
    var r = mos[mos.length - 1];
    f = fakturaOqish_(r.url);
    if (f.yangiUrl) inv.getRange(r.qator, 1).setValue(f.yangiUrl); // Excel qayta-qayta o'girilmasin
  }
  f.davrFaktura = f.davr;
  f.davr = davr;
  return f;
}

/** Fakturalar varag'iga qo'lda qo'yilgan YANGI havolalarni o'qiydi (allaqachon ✅ o'qilganlariga tegmaydi) */
function fakturalarniTekshirish() {
  var ui = SpreadsheetApp.getUi(), ss = SpreadsheetApp.getActive();
  var inv = ss.getSheetByName(SH.INV);
  var L = fakturalarRoyxati_(ss).filter(function (r) { return r.holat.indexOf('✅') !== 0; });
  if (!L.length) {
    ui.alert('Yangi havola yo\'q. Fakturani kompyuterdan yuklash uchun: 📤 Faktura yuklash (Excel).\n' +
      'Havolani qo\'lda qo\'ysangiz — "' + SH.INV + '" varag\'ining A ustuniga havola, B ustuniga oy (masalan 2026-11) yozing.');
    return;
  }
  var xabar = [];
  L.forEach(function (r) {
    try {
      var f = fakturaOqish_(r.url);
      if (f.yangiUrl) inv.getRange(r.qator, 1).setValue(f.yangiUrl);
      var davr = r.davr || f.davr;
      if (!davr) {
        inv.getRange(r.qator, 5).setValue('❌ Hisob davri aniqlanmadi — B ustuniga oyni yozing (masalan 2026-11)');
        xabar.push('Qator ' + r.qator + ': hisob davri aniqlanmadi — B ustuniga oyni yozing');
        return;
      }
      var ogoh = r.davr && f.davr && r.davr !== f.davr ? ' (fakturaning o\'zida ' + f.davr + ' yozilgan!)' : '';
      f.davr = davr;
      var jami = itogoJami_(f);
      davrYoz_(inv, r.qator, davr);
      inv.getRange(r.qator, 3, 1, 3).setValues([[Object.keys(f.raqamlar).length, jami,
        '✅ O\'qildi ' + Utilities.formatDate(new Date(), TZ, 'dd.MM.yyyy HH:mm') + (f.izoh ? ' — ' + f.izoh : '') + ogoh]]);
      var yangi = yangiRaqamlarniQoshish_(ss, f);
      var sol = fakturaTekshiruvi_(ss, f);
      xabar.push(oyNomi(davr) + ': ' + Object.keys(f.raqamlar).length + ' ta raqam' + ogoh +
        (yangi ? ' — ' + yangi + ' ta YANGI raqam Raqamlar\'ga qo\'shildi (egasi aniqlanmagan 🔔)' : '') +
        ' — ⚠️ farqi bor: ' + sol.soni.farq + ' ta ("' + sol.varaq + '")');
    } catch (e) {
      inv.getRange(r.qator, 5).setValue('❌ ' + e.message);
      xabar.push('Qator ' + r.qator + ': xato — ' + e.message);
    }
  });
  ui.alert('Fakturalar:\n' + xabar.join('\n'));
}

function itogoJami_(f) {
  var jami = 0;
  Object.keys(f.raqamlar).forEach(function (k) { jami += f.raqamlar[k].itogo; });
  return yaxlit(jami);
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

/** Fakturada bor, Raqamlar varag'ida yo'q raqamlarni Raqamlar'ga qo'shadi (egasi aniqlanmagan bo'lib) */
function yangiRaqamlarniQoshish_(ss, faktura) {
  var num = ss.getSheetByName(SH.NUM);
  var n = num.getLastRow() - 1;
  var bor = {};
  if (n > 0) num.getRange(2, C.RAQAM, n, 1).getValues().forEach(function (r) { var k = raqamNorm(r[0]); if (k) bor[k] = true; });
  var narxlar = tariflarXaritasi_(ss);
  var qatorlar = yangiRaqamQatorlari(faktura, bor, function (t) { var x = narxlar[tarifKalit(t)]; return x === undefined ? null : x; });
  if (!qatorlar.length) return 0;
  var start = oxirgiRaqamQatori_(num) + 1;
  qatorlarYetarli_(num, start + qatorlar.length);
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
  var ss = SpreadsheetApp.getActive();
  var std = oyQosh(Utilities.formatDate(new Date(), TZ, 'yyyy-MM'), -1); // odatda o'tgan oyning fakturasi keladi
  var yuklangan = fakturalarRoyxati_(ss).filter(function (r) { return r.davr; })
    .map(function (r) { return r.davr; }).sort().map(function (d) { return oyNomi(d) + ' (' + d + ')'; });
  var html = HtmlService.createHtmlOutput(
    '<style>body{font-family:Arial;font-size:13px}label{display:block;margin-top:10px;font-weight:bold}' +
    'input{padding:6px;font-size:14px}button{margin-top:14px;padding:8px 16px;background:#1f4e79;color:#fff;border:0;border-radius:4px}' +
    '#x{margin-top:10px;white-space:pre-wrap}.izoh{color:#666;font-size:12px}</style>' +
    '<label>1) Bu qaysi oyning fakturasi?</label>' +
    '<input type="month" id="oy" value="' + std + '" placeholder="YYYY-MM">' +
    '<div class="izoh">Fakturadagi "Расчетный период" oyini tanlang (odatda o\'tgan oy). ' +
    'Masalan: Noyabr fakturasi → Dekabr ushlanmasini hisoblashda ishlatiladi.</div>' +
    '<label>2) Fakturani tanlang (.xlsx / .xls)</label><input type="file" id="f" accept=".xlsx,.xls">' +
    '<div class="izoh">Yuklangan fakturalar: ' + (yuklangan.length ? yuklangan.join(', ') : 'hali yo\'q') + '<br>' +
    'Shu oy oldin yuklangan bo\'lsa — yangisi bilan almashtiriladi.</div>' +
    '<button id="b" onclick="yukla()">Yuklash</button><div id="x"></div>' +
    '<script>function $(i){return document.getElementById(i)}' +
    'function yukla(){var f=$("f").files[0],oy=($("oy").value||"").trim();' +
    'if(!/^\\d{4}-\\d{2}$/.test(oy)){$("x").innerText="Oyni tanlang (YYYY-MM, masalan 2026-11)";return}' +
    'if(!f){$("x").innerText="Fayl tanlanmagan";return}' +
    '$("b").disabled=true;$("x").innerText="Yuklanmoqda... (bir oz kuting)";' +
    'var r=new FileReader();r.onload=function(){var b64=r.result.split(",")[1];' +
    'google.script.run.withSuccessHandler(function(m){$("x").innerText=m;$("b").disabled=false})' +
    '.withFailureHandler(function(e){$("x").innerText="❌ "+e.message;$("b").disabled=false})' +
    '.fakturaYuklash(f.name,b64,oy)};r.readAsDataURL(f)}</script>').setWidth(500).setHeight(430);
  SpreadsheetApp.getUi().showModalDialog(html, '📤 Faktura yuklash');
}

function fakturaYuklash(nom, b64, davr) {
  davr = davrMatn(davr);
  if (!davr) throw new Error('Qaysi oyning fakturasi ekanini tanlang (YYYY-MM)');
  return qulf_(function () {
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
    var ogoh = f.davr && f.davr !== davr
      ? '\n\n⚠️ Diqqat: fakturaning o\'zida hisob davri ' + oyNomi(f.davr) + ' (' + f.davr + ') deb yozilgan, siz ' + oyNomi(davr) +
        ' ni tanladingiz. ' + oyNomi(davr) + ' deb saqlandi. Xato bo\'lsa — "' + SH.INV + '" varag\'ining B ustunida tuzating.'
      : '';
    f.davr = davr;
    var inv = ss.getSheetByName(SH.INV);
    var jami = itogoJami_(f);
    var qator = inv.getLastRow() + 1;
    fakturalarRoyxati_(ss).forEach(function (r) { if (r.davr === davr) qator = r.qator; }); // shu oy qayta yuklansa — almashtiriladi
    qatorlarYetarli_(inv, qator);
    inv.getRange(qator, 2).setNumberFormat('@');
    inv.getRange(qator, 1, 1, 5).setValues([[url, davr, Object.keys(f.raqamlar).length, jami,
      '✅ Yuklandi ' + Utilities.formatDate(new Date(), TZ, 'dd.MM.yyyy HH:mm') + ' (' + nom + ')']]);
    inv.getRange(qator, 4).setNumberFormat(PUL_FORMAT);
    var yangi = yangiRaqamlarniQoshish_(ss, f);
    var sol = fakturaTekshiruvi_(ss, f);
    return '✅ ' + oyNomi(davr) + ' fakturasi yuklandi: ' + Object.keys(f.raqamlar).length + ' ta raqam, jami ИТОГО ' + pul(jami) +
      '\n("' + SH.INV + '" varag\'ida, B ustunida ' + davr + ' deb yozildi.)' + ogoh +
      '\n\n🔍 Raqamlar bo\'yicha solishtirish: ✅ mos ' + sol.soni.mos + ' ta, ⚠️ farqi bor ' + sol.soni.farq + ' ta' +
      (sol.turlar ? '\n' + sol.turlar : '') + '\nTafsiloti: "' + sol.varaq + '" varag\'ida.' +
      (yangi ? '\n🔔 ' + yangi + ' ta yangi raqam Raqamlar\'ga qo\'shildi (egasi aniqlanmagan).' : '') +
      '\n\nKeyingi qadam: 💰 Oylik ushlanmani hisoblash → ' + oyQosh(davr, 1) + ' (' + oyNomi(oyQosh(davr, 1)) + ').';
  });
}

/** Fakturani raqamlar bo'yicha solishtirib, "Faktura tekshiruvi YYYY-MM" varag'iga yozadi */
function fakturaTekshiruvi_(ss, f) {
  var num = ss.getSheetByName(SH.NUM);
  var oxir = oxirgiRaqamQatori_(num);
  var raqamlar = oxir >= 2 ? num.getRange(2, 1, oxir - 1, NUM_HEADERS.length).getValues() : [];
  var res = fakturaSolishtir(f, raqamlar, { tarixRows: varaqQatorlari_(ss, SH.HIST, 6), xizmatRows: varaqQatorlari_(ss, SH.SERV, 5),
    narxlar: tariflarXaritasi_(ss), internet: internetRoyxati_(ss) });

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
    qatorlarYetarli_(sh, 4 + v.length);
    sh.getRange(5, 2, v.length, 1).setNumberFormat('@');
    sh.getRange(5, 1, v.length, h.length).setValues(v);
    sh.getRange(5, 6, v.length, 3).setNumberFormat(PUL_FORMAT);
    if (res.soni.farq) sh.getRange(5, 1, res.soni.farq, h.length).setBackground('#fff3cd');
  }
  sh.setFrozenRows(4);
  sh.setColumnWidth(1, 50); sh.setColumnWidth(2, 120); sh.setColumnWidth(3, 280); sh.setColumnWidths(4, 2, 140);
  sh.setColumnWidths(6, 3, 120); sh.setColumnWidth(9, 480);
  if (v.length) sh.getRange(4, 1, v.length + 1, h.length).createFilter();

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
  var davrlar = fakturalarRoyxati_(ss).map(function (r) { return r.davr; }).filter(Boolean).sort();
  if (!davrlar.length) { ui.alert('Avval fakturani yuklang: 📤 Faktura yuklash (Excel).'); return; }
  var std = davrlar[davrlar.length - 1];
  var p = ui.prompt('🔍 Fakturani solishtirish', 'Qaysi oy fakturasi? (YYYY-MM)\nYuklanganlar: ' + davrlar.join(', ') +
    '\nBo\'sh qoldirsangiz: ' + std, ui.ButtonSet.OK_CANCEL);
  if (p.getSelectedButton() !== ui.Button.OK) return;
  var davr = davrMatn(p.getResponseText()) || std;
  var f = fakturaTop_(ss, davr);
  if (!f) { ui.alert(davr + ' davri uchun faktura topilmadi. Yuklanganlar: ' + davrlar.join(', ')); return; }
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
 *   • Kadrlar: "Ism Sharifi", "JSHIR", "Izox" — ismi bor qator = ishlaydi; Izox'dagi "FIO dd.mm.yyyy dan bo'shadi" = bo'shagan
 *     (agar izohdagi odam shu qatordagi odamning o'zi bo'lsa — u ishlaydi deb hisoblanmaydi)
 *   • Dekretchilar: "Dekretchi F.I.Sh." — ishlaydi (dekretda)
 *   • PPS: "F.I.Sh", "JSHSHIR", "JAMI SHTAT" — shtat > 0 ishlaydi, 0 bo'lsa bo'shagan
 *   • 🔗 Yagona xodimlar: "F.I.Sh.", "JSHSHIR" — ishlaydi
 */
function bazaniTekshirish() {
  var interaktiv = true;
  try { SpreadsheetApp.getUi(); } catch (e) { interaktiv = false; }
  var natija = qulf_(function () { return bazaniTekshirish_(interaktiv); });
  if (interaktiv && natija) SpreadsheetApp.getUi().alert(natija);
}

function bazaniTekshirish_(interaktiv) {
  var ss = SpreadsheetApp.getActive();
  var base = ss.getSheetByName(SH.BASE);
  var num = ss.getSheetByName(SH.NUM);
  if (!base || base.getLastRow() < 2) return '"' + SH.BASE + '" varag\'iga ishchilar va o\'qituvchilar bazasi havolasini qo\'ying.';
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
    return 'Xodimlar bazasini o\'qishda xato. "' + SH.BASE + '" varag\'idagi Holat ustunini ko\'ring.';
  }

  var n = num.getLastRow() - 1;
  if (n < 1) return '';
  var v = num.getRange(2, 1, n, NUM_HEADERS.length).getValues();
  var holat = [], jsh = [];
  v.forEach(function (r) {
    if (!raqamNorm(r[C.RAQAM - 1])) { holat.push([r[C.BAZADA - 1]]); jsh.push([r[C.JSHSHIR - 1] || '']); return; }
    var res = xodimHolati(r[C.FIO - 1], r[C.JSHSHIR - 1], baza);
    holat.push([r[C.ISTISNO - 1] === true ? '—' : res.holat]);
    // JSHSHIR faqat aniq topilganda yoziladi (taxminiy moslikda boshqa odamning JSHSHIR i yozilib qolmasin)
    jsh.push([r[C.JSHSHIR - 1] ? String(r[C.JSHSHIR - 1]) : (res.aniq && res.jsh ? res.jsh : '')]);
  });
  num.getRange(2, C.BAZADA, n, 1).setValues(holat);
  num.getRange(2, C.JSHSHIR, n, 1).setNumberFormat('@').setValues(jsh);
  var bell = ogohlantirishniYangilash_(ss);
  return interaktiv ? 'Tekshiruv tugadi. Bazada ' + baza.soni + ' ta ishlayotgan xodim topildi.\n' +
    '🔔 Bo\'shagan / bazada yo\'q, lekin raqami faol: ' + bell + ' ta' +
    '\n\nYuqoridagi 🔔 menyudagi son jadval qayta ochilganda yangilanadi.' : '';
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

  var fakt = fakturalarRoyxati_(ss);
  var davrlar = fakt.map(function (r) { return r.davr; }).filter(Boolean).sort();
  var standart = davrlar.length ? oyQosh(davrlar[davrlar.length - 1], 1) : Utilities.formatDate(new Date(), TZ, 'yyyy-MM');

  var javob = ui.prompt('Oylik ushlanma', 'Qaysi oy uchun hisoblaymiz? (YYYY-MM)\nBo\'sh qoldirsangiz: ' + standart + ' (' + oyNomi(standart) + ')\n' +
    'Bazaviy to\'lov shu oy uchun, qo\'shimcha xizmatlar oldingi oy fakturasidan olinadi.\n' +
    'Yuklangan fakturalar: ' + (davrlar.length ? davrlar.join(', ') : 'yo\'q'), ui.ButtonSet.OK_CANCEL);
  if (javob.getSelectedButton() !== ui.Button.OK) return;
  var matn = (javob.getResponseText() || '').trim();
  var oy = matn ? davrMatn(matn) : standart;
  if (!oy) { ui.alert('Format: YYYY-MM, masalan ' + standart); return; }
  var oldingi = oyQosh(oy, -1);

  var faktura = fakturaTop_(ss, oldingi);
  if (!faktura) {
    var b = ui.alert(oyNomi(oldingi) + ' fakturasi topilmadi',
      oyNomi(oy) + ' ushlanmasi ' + oyNomi(oldingi) + ' (' + oldingi + ') fakturasidan hisoblanadi, lekin u "' + SH.INV + '" varag\'ida yo\'q.\n\n' +
      'Yuklangan fakturalar: ' + (davrlar.length ? davrlar.map(function (d) { return oyNomi(d) + ' (' + d + ')'; }).join(', ') : 'yo\'q') + '\n\n' +
      'Agar ' + oyNomi(oldingi) + ' fakturasini yuklagan bo\'lsangiz — "' + SH.INV + '" varag\'ida o\'sha qatorning B ustuniga (Hisob davri) ' +
      oldingi + ' deb yozing va qayta hisoblang. Yoki 📤 Faktura yuklash orqali oyni tanlab qayta yuklang.\n\n' +
      'Hozircha faqat bazaviy to\'lov hisoblansinmi?', ui.ButtonSet.YES_NO);
    if (b !== ui.Button.YES) return;
  } else if (faktura.davrFaktura && faktura.davrFaktura !== oldingi) {
    var d0 = ui.alert('Diqqat', '"' + SH.INV + '" varag\'ida bu faktura ' + oldingi + ' deb belgilangan, lekin fakturaning o\'zida hisob davri ' +
      faktura.davrFaktura + '. Shu faktura bilan davom etamizmi?', ui.ButtonSet.YES_NO);
    if (d0 !== ui.Button.YES) return;
  }

  var arxivRows = varaqQatorlari_(ss, SH.ARXIV, ARXIV_HEADERS.length);
  if (!arxivRows.some(function (r) { return davrMatn(r[0]) === oldingi; })) {
    var dv = ui.alert('O\'tgan oy arxivi yo\'q', oyNomi(oldingi) + ' ushlanmasi arxivda topilmadi — o\'tgan oy tuzatishi va o\'tgan oydan ' +
      'qolgan qarzlar bu safar hisoblanmaydi. Bu birinchi hisob bo\'lsa — normal holat. Davom etamizmi?', ui.ButtonSet.YES_NO);
    if (dv !== ui.Button.YES) return;
  }

  var natija = qulf_(function () {
    var yangiSoni = faktura ? yangiRaqamlarniQoshish_(ss, faktura) : 0;
    var num = ss.getSheetByName(SH.NUM);
    var raqamlar = num.getLastRow() > 1 ? num.getRange(2, 1, num.getLastRow() - 1, NUM_HEADERS.length).getValues() : [];
    var arxSh = ss.getSheetByName(SH.ARXIV) || varaqOlish_(ss, SH.ARXIV, ARXIV_HEADERS);
    arxivRows = varaqQatorlari_(ss, SH.ARXIV, ARXIV_HEADERS.length);

    var n = hisobla(raqamlar, varaqQatorlari_(ss, SH.HIST, 6), faktura, oy, {
      xizmatRows: varaqQatorlari_(ss, SH.SERV, 5), ushlRows: varaqQatorlari_(ss, SH.USHL, 3), arxivRows: arxivRows,
      egaRows: varaqQatorlari_(ss, SH.EGA, 4), internet: internetRoyxati_(ss), narxlar: tariflarXaritasi_(ss) });

    // Arxiv: shu oyning eski yozuvlari o'chiriladi va yangisi yoziladi (keyingi oylar tuzatishi uchun)
    var hozir = new Date();
    var yangiArx = arxivRows.filter(function (r) { return davrMatn(r[0]) !== oy; }).map(function (r) {
      r = r.slice(); r[0] = davrMatn(r[0]) || String(r[0]); r[9] = davrMatn(r[9]); return r;
    }).concat(n.arxiv.map(function (r) { r = r.slice(); r[8] = hozir; return r; }));
    if (arxSh.getLastRow() > 1) arxSh.getRange(2, 1, arxSh.getLastRow() - 1, ARXIV_HEADERS.length).clearContent();
    if (yangiArx.length) {
      qatorlarYetarli_(arxSh, yangiArx.length + 1);
      arxSh.getRange(2, 1, yangiArx.length, 1).setNumberFormat('@');
      arxSh.getRange(2, 3, yangiArx.length, 1).setNumberFormat('@');
      arxSh.getRange(2, 10, yangiArx.length, 1).setNumberFormat('@');
      arxSh.getRange(2, 1, yangiArx.length, ARXIV_HEADERS.length).setValues(yangiArx);
    }

    if (faktura && raqamlar.length) {
      num.getRange(2, C.QOSHIMCHA, raqamlar.length, 1).setValues(n.qoshimchaUstun);
      num.getRange(1, C.QOSHIMCHA).setValue("Qo'shimcha (" + oyNomi(oldingi) + ')');
    }
    natijaniYozish_(ss, oy, oldingi, n, !!faktura);
    n.yangiSoni = yangiSoni;
    return n;
  });

  ui.alert('✅ ' + oyNomi(oy) + ' ushlanmasi hisoblandi',
    'Xodimlar: ' + natija.xodimlar.length + '\nJami ushlanma: ' + pul(natija.jami.jami) +
    '\n  bazaviy: ' + pul(natija.jami.baza) + '\n  qo\'shimcha (' + oyNomi(oldingi) + '): ' + pul(natija.jami.qosh) +
    (natija.jami.tuz ? '\n  o\'tgan oylar tuzatishi: ' + pul(natija.jami.tuz) : '') +
    (natija.jami.oldQarz ? '\n  o\'tgan oydan xodimlarga qarz: ' + pul(natija.jami.oldQarz) : '') +
    (natija.jami.qarz ? '\n  ⚠️ keyingi oyga o\'tgan xodim qarzi: ' + pul(natija.jami.qarz) : '') +
    (natija.jami.egasiz ? '\n  🔔 egasi aniqlanmagani uchun ushlanmadi: ' + pul(natija.jami.egasiz) : '') +
    (natija.xizmatXabar ? '\n\n📶 ' + natija.xizmatXabar + ' ta raqamda fakturadagi qo\'shimcha xizmat ro\'yxatga mos emas (Tekshiruv\'da).' : '') +
    '\n\nTekshiruv: ' + natija.tekshiruv.length + ' ta holat ("Tafsilot ' + oy + '" varag\'i oxirida).' +
    (natija.yangiSoni ? '\n\n🔔 Fakturada ' + natija.yangiSoni + ' ta yangi raqam topildi va Raqamlar\'ga qo\'shildi. ' +
      'Egasi aniqlanmagan — FIO va faollashtirilgan sanani yozing, keyin qayta hisoblang.' : ''), ui.ButtonSet.OK);
}

function natijaniYozish_(ss, oy, oldingi, n, fakturaBor) {
  var nomU = 'Ushlanma ' + oy, nomT = 'Tafsilot ' + oy;
  [nomU, nomT].forEach(function (nm) { var s = ss.getSheetByName(nm); if (s) ss.deleteSheet(s); });

  // --- Xodimlar bo'yicha
  var u = ss.insertSheet(nomU, 1);
  u.getRange('A1').setValue(oyNomi(oy) + ' ushlanmasi — bazaviy: ' + oyNomi(oy) + ', qo\'shimcha: ' +
    (fakturaBor ? oyNomi(oldingi) + ' fakturasi' : 'faktura yo\'q')).setFontSize(13).setFontWeight('bold');
  u.getRange('A2').setValue('Hisoblangan: ' + Utilities.formatDate(new Date(), TZ, 'dd.MM.yyyy HH:mm') +
    '   Qizil qatorlar — egasi bo\'shagan, ushlanmani tekshiring').setFontColor('#777777');
  var h = ['№', 'FIO', 'JSHSHIR', 'Raqamlar', 'Soni', 'Bazaviy (' + oyNomi(oy) + ')', 'Qo\'shimcha (' + oyNomi(oldingi) + ')',
    'O\'tgan oylar tuzatishi', 'O\'tgan oydan qarz', 'JAMI USHLANMA', 'Xodimga qarz (keyingi oyga)', 'Izoh'];
  u.getRange(3, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#1f4e79').setFontColor('#fff').setWrap(true);
  var rows = n.xodimlar.map(function (x, i) {
    return [i + 1, x.fio, x.jsh || '', x.raqamlar.join(', '), x.raqamlar.length, x.baza, x.qosh, x.tuz, x.oldQarz, x.jami, x.qarz, x.izoh];
  });
  qatorlarYetarli_(u, 4 + rows.length + 1);
  if (rows.length) {
    u.getRange(4, 3, rows.length, 1).setNumberFormat('@');
    u.getRange(4, 1, rows.length, h.length).setValues(rows);
    u.getRange(4, 4, rows.length, 1).setWrap(true);
    n.xodimlar.forEach(function (x, i) { if (x.boshagan) u.getRange(4 + i, 1, 1, h.length).setBackground('#f8d7da'); });
  }
  var t = 4 + rows.length;
  u.getRange(t, 1, 1, h.length).setValues([['', 'JAMI', '', '', n.xodimlar.reduce(function (s, x) { return s + x.raqamlar.length; }, 0),
    n.jami.baza, n.jami.qosh, n.jami.tuz, n.jami.oldQarz, n.jami.jami, n.jami.qarz, '']]).setFontWeight('bold').setBackground('#d9e1f2');
  u.getRange(4, 6, rows.length + 1, 6).setNumberFormat(PUL_FORMAT);
  u.getRange(4, 10, rows.length + 1, 1).setFontWeight('bold');
  u.getRange(4, 11, rows.length + 1, 1).setFontColor('#c00000');
  u.setFrozenRows(3);
  u.setColumnWidth(1, 40); u.setColumnWidth(2, 300); u.setColumnWidth(3, 130); u.setColumnWidth(4, 260); u.setColumnWidth(5, 50);
  u.setColumnWidths(6, 6, 120); u.setColumnWidth(12, 360);

  // --- Raqamlar bo'yicha tafsilot
  var d = ss.insertSheet(nomT, 2);
  var dh = ['Raqam', 'FIO', 'Tarif', 'Bazaviy (' + oyNomi(oy) + ')', 'Faktura ИТОГО (' + oyNomi(oldingi) + ')',
    'To\'lov (' + oyNomi(oldingi) + ')', 'Qo\'shimcha (' + oyNomi(oldingi) + ')', 'O\'tgan oylar tuzatishi', 'JAMI', 'Izoh'];
  d.getRange(1, 1, 1, dh.length).setValues([dh]).setFontWeight('bold').setBackground('#1f4e79').setFontColor('#fff').setWrap(true);
  var dr = n.tafsilot.map(function (x) { return [x.raqam, x.fio, x.tarif, x.baza, x.itogo, x.bazaOld, x.qosh, x.tuz, x.jami, x.izoh]; });
  qatorlarYetarli_(d, dr.length + n.tekshiruv.length + 10);
  if (dr.length) {
    d.getRange(2, 1, dr.length, 1).setNumberFormat('@');
    d.getRange(2, 1, dr.length, dh.length).setValues(dr);
  }
  d.getRange(2, 4, dr.length + 1, 6).setNumberFormat(PUL_FORMAT);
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

function ikki(n) { n = Number(n); return (n < 10 ? '0' : '') + n; }

function oyQosh(ym, n) {
  var y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7)) - 1 + n;
  y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  return y + '-' + ikki(m + 1);
}

function oyNomi(ym) {
  return OYLAR[Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(0, 4);
}

/** Oyning o'rtasi (15-sana) — oy davomida egasi almashsa, oyning ko'p qismini ushlagan ega olinadi */
function oyOrtasi(ym) {
  return new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 15);
}

var OY_NOMLARI = [['январ|yanvar', 1], ['феврал|fevral', 2], ['март|mart', 3], ['апрел|aprel', 4], ['ма[йя]|may', 5],
  ['июн|iyun', 6], ['июл|iyul', 7], ['август|avgust', 8], ['сентябр|senty?abr', 9], ['октябр|okty?abr', 10],
  ['ноябр|noyabr', 11], ['декабр|dekabr', 12]];

/** Matn ichidan hisob davrini topadi: "2025-11-01", "01.11.2025", "Ноябрь 2025" → '2025-11'; topilmasa '' */
function davrMatndan(s) {
  s = String(s === null || s === undefined ? '' : s);
  var m = s.match(/(\d{4})-(\d{2})-\d{2}/);
  if (m) return m[1] + '-' + m[2];
  m = s.match(/(?:^|[^\d])\d{1,2}[.\/](\d{1,2})[.\/](\d{4})(?![\d])/);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) return m[2] + '-' + ikki(m[1]);
  for (var i = 0; i < OY_NOMLARI.length; i++) {
    m = s.match(new RegExp('(?:' + OY_NOMLARI[i][0] + ')[^\\d]{0,12}(\\d{4})', 'i'));
    if (m) return m[1] + '-' + ikki(OY_NOMLARI[i][1]);
  }
  return '';
}

/**
 * Jadvaldagi davr qiymatini 'YYYY-MM' ga keltiradi. Sheets '2025-11' ni sanaga aylantirib yuborsa ham to'g'ri o'qiladi.
 * Qabul qiladi: Date, '2025-11', '2025.11', '11.2025', '11/2025', '01.11.2025', 'Noyabr 2025'. Tanilmasa ''.
 */
function davrMatn(x) {
  if (x instanceof Date) return isNaN(x.getTime()) ? '' : x.getFullYear() + '-' + ikki(x.getMonth() + 1);
  var s = String(x === null || x === undefined ? '' : x).trim();
  if (!s) return '';
  var m = s.match(/^(\d{4})[-.\/](\d{1,2})(?:[-.\/]\d{1,2})?$/);
  if (m) return Number(m[2]) >= 1 && Number(m[2]) <= 12 ? m[1] + '-' + ikki(m[2]) : '';
  m = s.match(/^(\d{1,2})[-.\/](\d{4})$/);
  if (m) return Number(m[1]) >= 1 && Number(m[1]) <= 12 ? m[2] + '-' + ikki(m[1]) : '';
  return davrMatndan(s);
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
  return ikki(d.getDate()) + '.' + ikki(d.getMonth() + 1) + '.' + d.getFullYear();
}

/**
 * Bitta raqamning berilgan oy uchun to'lovi (tarif + ro'yxatdagi qo'shimcha xizmatlar).
 * row: Raqamlar qatori; tarix: tarif o'zgarishlari [{sana, eski, yangi}]
 * opt.xizmatlar: [{xizmat, summa, boshOy:'YYYY-MM', oylar}] — har oy to'liq summa
 * opt.toxtash: [{dan:Date, gacha:Date|null}] — Ushlanmasin davrlari (dan ≤ kun < gacha hisoblanmaydi)
 * opt.ushlanmasin: Raqamlar'dagi ✓ (davr yozilmagan bo'lsa — butun vaqt hisoblanmaydi)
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

/** Raqam berilgan oyda faolmi (ulangan va o'chirilmagan) */
function oydaFaol(row, ym) {
  var y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7)) - 1;
  var faol = sanaOl(row[C.FAOL - 1]), ochir = sanaOl(row[C.OCHIR - 1]);
  return !(faol && faol > new Date(y, m + 1, 0)) && !(ochir && ochir < new Date(y, m, 1));
}

/**
 * Bir raqam Raqamlar varag'ida bir necha marta bo'lsa (o'chirilib, keyin boshqa xodimga qayta berilgan),
 * faktura shu oyda FAOL bo'lgan qatorga biriktiriladi (teng bo'lsa — pastdagi, ya'ni yangisi).
 * → {raqam: qator indeksi}
 */
function asosiyQatorlar(raqamlar, ym) {
  var res = {}, daraja = {};
  raqamlar.forEach(function (row, i) {
    var k = raqamNorm(row[C.RAQAM - 1]);
    if (!k) return;
    var d = oydaFaol(row, ym) ? 2 : (!sanaOl(row[C.OCHIR - 1]) ? 1 : 0);
    if (res[k] === undefined || d >= daraja[k]) { res[k] = i; daraja[k] = d; }
  });
  return res;
}

/** Berilgan sanada raqam egasi kim edi. oz: [{sana, eski, yangi}] — Egalar tarixi; hozirgi: Raqamlar'dagi FIO */
function egaSanada(oz, hozirgi, sana) {
  var t = (oz || []).slice().sort(function (a, b) { return a.sana - b.sana; });
  for (var i = 0; i < t.length; i++) if (t[i].sana > sana) return t[i].eski;
  return hozirgi;
}

/** Faktura varag'i qiymatlari (2D massiv) → {davr:'YYYY-MM'|null, raqamlar:{raqam:{tarif, itogo, usl, fio}}} */
function fakturaParse(v) {
  var hRow = -1, davr = '';
  for (var r = 0; r < Math.min(v.length, 30); r++) {
    for (var c = 0; c < v[r].length; c++) {
      var s = String(v[r][c]);
      if (!davr && /Расч[её]тный период|Отч[её]тный период|Hisob davri/i.test(s)) {
        // davr shu katakning o'zida yoki o'ng tomondagi kataklarda (matn yoki Sheets o'girgan sana)
        for (var c2 = c; c2 < v[r].length && !davr; c2++) {
          var x = v[r][c2];
          davr = x instanceof Date ? davrMatn(x) : davrMatndan(x);
        }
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
    if (res[raqam]) { res[raqam].itogo += it; if (us !== null) res[raqam].usl = (res[raqam].usl || 0) + us; continue; }
    res[raqam] = { tarif: cT >= 0 ? String(v[i][cT]) : '', itogo: it, usl: us, fio: cF >= 0 ? String(v[i][cF]) : '' };
  }
  // Davr topilmasa xato emas — oyni foydalanuvchi yuklashda tanlaydi
  return { davr: davr || null, raqamlar: res };
}

/**
 * Fakturani har bir raqam bo'yicha bazadagi ma'lumot bilan solishtiradi (sof funksiya).
 * opt: { tarixRows, xizmatRows, narxlar: {TARIF_KALIT: narx}, internet }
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
      boshOy: s.getFullYear() + '-' + ikki(s.getMonth() + 1) });
  });
  var narxlar = opt.narxlar || {};
  var asosiy = asosiyQatorlar(raqamlar, P);
  var out = [], bor = {};
  raqamlar.forEach(function (row, idx) {
    var raqam = raqamNorm(row[C.RAQAM - 1]);
    if (!raqam || asosiy[raqam] !== idx) return;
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
    var oyIchidaOzgardi = t.some(function (x) { return x.sana > bosh && x.sana <= ohir; });
    if (fi.tarif && tarifKalit(fi.tarif) !== tarifKalit(bazaTarif))
      muammo.push('Tarif o\'zgargan: bazada "' + bazaTarif + '", fakturada "' + fi.tarif + '"');
    var fNarx = narxlar[tarifKalit(fi.tarif)];
    var bizNarx = Number(row[C.SUMMA - 1]) || 0;
    if (fNarx !== undefined && Math.abs(fNarx - bizNarx) >= 1)
      muammo.push('Oylik to\'lov farqi: bazada ' + bizNarx + ', fakturadagi "' + fi.tarif + '" tarifi narxi ' + fNarx);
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
  return '';
}

/**
 * Asosiy hisob.
 * raqamlar: Raqamlar qatorlari; tarixRows: Tarif tarixi qatorlari; faktura: fakturaParse natijasi yoki null; oy: 'YYYY-MM'
 * opt: { xizmatRows, ushlRows, arxivRows (Ushlanma arxivi), egaRows (Egalar tarixi), internet, narxlar }
 *
 * Arxiv qatorlari (10 ustun): [oy, tur, raqam, fio, bazaviy, qo'shimcha, tuzatish, jami, hisoblangan, qaysi oy uchun]
 *   tur 'raqam'    — shu oyda raqam bo'yicha ushlangan summalar (egasi yo'q bo'lsa bazaviy 0)
 *   tur 'tuz'      — tuzatish; J ustuni = qaysi oyga tegishli
 *   tur 'qarz'     — xodimga qarz (manfiy), C ustunida JSHSHIR
 *   tur 'kutilgan' — egasi aniqlanmagani uchun ushlanmagan qo'shimcha (egasi yozilgach ushlanadi)
 */
function hisobla(raqamlar, tarixRows, faktura, oy, opt) {
  opt = opt || {};
  var oldingi = oyQosh(oy, -1);
  var tarix = {}, xizmat = {}, toxtash = {}, ega = {};
  (tarixRows || []).forEach(function (r) {
    var k = raqamNorm(r[0]), s = sanaOl(r[1]);
    if (!k || !s) return;
    (tarix[k] = tarix[k] || []).push({ sana: s, eskiTarif: r[2], eski: r[3], yangiTarif: r[4], yangi: r[5] });
  });
  (opt.xizmatRows || []).forEach(function (r) {
    var k = raqamNorm(r[0]), s = sanaOl(r[3]);
    if (!k || !s || !(Number(r[2]) > 0)) return;
    (xizmat[k] = xizmat[k] || []).push({ xizmat: String(r[1]), summa: Number(r[2]), oylar: Number(r[4]) || 1,
      boshOy: s.getFullYear() + '-' + ikki(s.getMonth() + 1) });
  });
  (opt.ushlRows || []).forEach(function (r) {
    var k = raqamNorm(r[0]), s = sanaOl(r[1]);
    if (!k || !s) return;
    (toxtash[k] = toxtash[k] || []).push({ dan: s, gacha: sanaOl(r[2]) });
  });
  (opt.egaRows || []).forEach(function (r) {
    var k = raqamNorm(r[0]), s = sanaOl(r[3]);
    if (!k || !s) return;
    (ega[k] = ega[k] || []).push({ sana: s, eski: String(r[1] || '').trim(), yangi: String(r[2] || '').trim() });
  });
  var narxlar = opt.narxlar || {};

  // --- Arxiv
  var arxBaza = {}, arxTuz = {}, tuzQatoriBor = {}, eskiTuz = {}, arxOylar = {}, qarzlar = [], kutilgan = {};
  (opt.arxivRows || []).forEach(function (r) {
    var m = davrMatn(r[0]);
    if (!m || m >= oy) return;
    var tur = String(r[1]), k = raqamNorm(r[2]), key = k + '|' + m;
    if (tur === 'raqam' && k) {
      arxBaza[key] = (arxBaza[key] || 0) + (Number(r[4]) || 0);
      (arxOylar[k] = arxOylar[k] || {})[m] = true;
      if (Number(r[6])) eskiTuz[key] = (eskiTuz[key] || 0) + Number(r[6]);
    } else if (tur === 'tuz' && k) {
      tuzQatoriBor[key] = true;
      var maqsad = davrMatn(r[9]);
      if (maqsad) arxTuz[k + '|' + maqsad] = (arxTuz[k + '|' + maqsad] || 0) + (Number(r[6]) || 0);
    } else if (tur === 'qarz' && m === oldingi && Number(r[7]) < 0) {
      qarzlar.push({ fio: String(r[3] || ''), jsh: jshNorm(r[2]), qarz: Number(r[7]) });
    } else if (tur === 'kutilgan' && k && m === oldingi) {
      kutilgan[k] = (kutilgan[k] || 0) + (Number(r[5]) || 0);
    }
  });
  // Eski (birlashtirilgan) arxiv: 'raqam' qatoridagi tuzatish o'tgan oyga tegishli edi
  Object.keys(eskiTuz).forEach(function (key) {
    if (tuzQatoriBor[key]) return;
    var p = key.split('|'), t = p[0] + '|' + oyQosh(p[1], -1);
    arxTuz[t] = (arxTuz[t] || 0) + eskiTuz[key];
  });

  // --- Xodim kaliti: JSHSHIR bo'lsa shu bo'yicha (bir xil ismli ikki xodim qo'shilib ketmasin)
  var ismJsh = {};
  raqamlar.forEach(function (row) {
    var j = jshNorm(row[C.JSHSHIR - 1]), ik = ismKalit(row[C.FIO - 1]);
    if (!j || !ik) return;
    ismJsh[ik] = ismJsh[ik] === undefined || ismJsh[ik] === j ? j : null;
  });
  function xKalit(fio, jsh) {
    var j = jshNorm(jsh), ik = ismKalit(fio);
    if (!j && ik && ismJsh[ik]) j = ismJsh[ik];
    return j ? 'J' + j : 'I' + (ik || String(fio).trim());
  }
  var xodim = {};
  function xOl(fio, jsh) {
    var key = xKalit(fio, jsh);
    var x = xodim[key] = xodim[key] || { fio: fio, jsh: '', raqamlar: [], baza: 0, qosh: 0, tuz: 0, jami: 0, oldQarz: 0, izoh: [], boshagan: '' };
    var j = jshNorm(jsh) || (ismJsh[ismKalit(fio)] || '');
    if (j && !x.jsh) x.jsh = j;
    return x;
  }

  // --- Qatorlarni tayyorlash
  var asosiy = asosiyQatorlar(raqamlar, oldingi);
  var guruh = {}, ochiqSoni = {};
  var qator = raqamlar.map(function (row0, i) {
    var raqam = raqamNorm(row0[C.RAQAM - 1]);
    if (!raqam) return null;
    var row = row0, summaIzoh = '';
    var s0 = row0[C.SUMMA - 1];
    if (s0 === '' || s0 === null || s0 === undefined) {
      var nx = narxlar[tarifKalit(row0[C.TARIF - 1])];
      if (nx !== undefined) { row = row0.slice(); row[C.SUMMA - 1] = nx; summaIzoh = "oylik to'lov bo'sh — Tariflar'dagi narx olindi (" + nx + ')'; }
      else summaIzoh = 'YOQ';
    }
    (guruh[raqam] = guruh[raqam] || []).push(i);
    if (!sanaOl(row0[C.OCHIR - 1])) ochiqSoni[raqam] = (ochiqSoni[raqam] || 0) + 1;
    return { raqam: raqam, row: row, summaIzoh: summaIzoh,
      o: { xizmatlar: xizmat[raqam], toxtash: toxtash[raqam], ushlanmasin: row0[C.USHLANMASIN - 1] === true } };
  });
  function davrsizUshlanmasin(raqam) {
    var ochiq = (toxtash[raqam] || []).some(function (d) { return !d.gacha; });
    return !ochiq && guruh[raqam].some(function (j) { return qator[j].o.ushlanmasin; });
  }

  var fR = faktura ? faktura.raqamlar : {};
  var yo = Number(oldingi.slice(0, 4)), mo = Number(oldingi.slice(5, 7)) - 1;
  var oldBosh = new Date(yo, mo, 1), oldOhir = new Date(yo, mo + 1, 0);
  var tafsilot = [], tekshiruv = [], korilgan = {}, arxiv = [], takrorAytildi = {};
  var jami = { baza: 0, itogo: 0, bazaOld: 0, qosh: 0, tuz: 0, jami: 0, egasiz: 0 };
  var qoshimchaUstun = [], xizmatXabar = 0;

  raqamlar.forEach(function (row0, i) {
    var q = qator[i];
    if (!q) { qoshimchaUstun.push(['']); return; }
    var raqam = q.raqam, row = q.row, fio = String(row[C.FIO - 1] || '').trim(), t = tarix[raqam] || [];
    var b = oylikBaza(row, t, oy, q.o);
    var bo = oylikBaza(row, t, oldingi, q.o);
    var bu = asosiy[raqam] === i;
    var fi = bu ? fR[raqam] : null;
    var itogo = fi ? fi.itogo : 0;
    var qosh = fi ? yaxlit(Math.max(0, yaxlit(itogo - bo.toliq)) * bo.ulush) : 0;
    qoshimchaUstun.push([faktura ? qosh : '']);
    korilgan[raqam] = true;
    if (ochiqSoni[raqam] > 1 && !takrorAytildi[raqam]) {
      takrorAytildi[raqam] = true;
      tekshiruv.push({ raqam: raqam, fio: fio, muammo: 'Raqamlar varag\'ida ' + ochiqSoni[raqam] + ' marta (o\'chirilmagan) — eskisiga "O\'chirilgan sana" yozing', summa: '' });
    }

    // --- O'tgan oylar tuzatishi: ushlangan bazaviy ↔ hozir qayta hisoblangan bazaviy
    var tuzlar = [], tuzIzoh = '';
    if (bu && arxOylar[raqam]) {
      if (davrsizUshlanmasin(raqam)) {
        tuzIzoh = 'Ushlanmasin ✓ qo\'yilgan, lekin qaysi kundan ekani yozilmagan — o\'tgan oylar tuzatilmadi';
      } else {
        var chegara = oyQosh(oy, -TUZATISH_OYLAR);
        Object.keys(arxOylar[raqam]).filter(function (X) { return X >= chegara; }).sort().forEach(function (X) {
          var kerak = 0;
          guruh[raqam].forEach(function (j) { kerak += oylikBaza(qator[j].row, t, X, qator[j].o).summa; });
          var d = yaxlit(kerak - arxBaza[raqam + '|' + X] - (arxTuz[raqam + '|' + X] || 0));
          if (Math.abs(d) >= 1) tuzlar.push({ oy: X, summa: d, fio: egaSanada(ega[raqam], fio, oyOrtasi(X)) });
        });
      }
    }
    var kut = bu ? yaxlit(kutilgan[raqam] || 0) : 0;
    if (!b.faol && !fi && !bo.faol && !tuzlar.length && !kut) return; // eski o'chirilgan, hisobga kirmaydi

    // --- Summalarni egalariga taqsimlash
    var jshRow = String(row[C.JSHSHIR - 1] || '');
    var ber = { baza: 0, qosh: 0, tuz: 0 }, egasiz = { baza: 0, qosh: 0 };
    var izoh = [];
    function berish(egasi, maydon, summa) {
      if (!summa) return false;
      if (!egasi) { if (maydon !== 'tuz') egasiz[maydon] += summa; return false; }
      ber[maydon] += summa;
      var x = xOl(egasi, egasi === fio ? jshRow : '');
      if (x.raqamlar.indexOf(raqam) < 0) x.raqamlar.push(raqam);
      x[maydon] += summa; x.jami += summa;
      return true;
    }
    if (b.izoh) izoh.push(b.izoh);
    if (q.summaIzoh && q.summaIzoh !== 'YOQ') izoh.push(q.summaIzoh);
    berish(fio, 'baza', b.summa);
    var fioQ = fi ? egaSanada(ega[raqam], fio, oyOrtasi(oldingi)) : fio;
    berish(fioQ, 'qosh', qosh);
    if (qosh && fioQ && fioQ !== fio) izoh.push('qo\'shimcha ' + oyNomi(oldingi) + ' egasidan ushlandi: ' + fioQ);
    if (berish(fio, 'qosh', kut)) izoh.push('egasi aniqlanmagan oylardagi qo\'shimcha: ' + kut);
    var tuzMatn = [];
    tuzlar.forEach(function (z) {
      if (!berish(z.fio, 'tuz', z.summa)) return;
      arxiv.push([oy, 'tuz', raqam, z.fio, 0, 0, z.summa, z.summa, '', z.oy]);
      tuzMatn.push(oyNomi(z.oy) + ' ' + (z.summa > 0 ? '+' : '') + z.summa + (z.fio !== fio ? ' (' + z.fio + ')' : ''));
    });
    if (tuzMatn.length) izoh.push('o\'tgan oylar tuzatishi: ' + tuzMatn.join(', '));
    if (tuzIzoh) izoh.push(tuzIzoh);

    var egasizJami = yaxlit(egasiz.baza + egasiz.qosh);
    if (!fio || egasizJami) {
      tekshiruv.push({ raqam: raqam, fio: '', muammo: '🔔 ' + EGASI_YOQ + ' — ushlanmadi (bazaviy ' + yaxlit(egasiz.baza) +
        ', qo\'shimcha ' + yaxlit(egasiz.qosh) + '). Egasini yozsangiz keyingi hisobda avtomatik ushlanadi (bazaviy — ' +
        TUZATISH_OYLAR + ' oygacha orqaga)', summa: egasizJami });
      jami.egasiz += egasizJami;
    }
    if (egasiz.qosh) arxiv.push([oy, 'kutilgan', raqam, '', 0, yaxlit(egasiz.qosh), 0, 0, '', '']);

    var jamiR = yaxlit(ber.baza + ber.qosh + ber.tuz);
    arxiv.push([oy, 'raqam', raqam, fio, yaxlit(ber.baza), yaxlit(ber.qosh), yaxlit(ber.tuz), jamiR, '', '']);

    // --- Tekshiruvlar
    var ochir = sanaOl(row[C.OCHIR - 1]), boshagan = sanaOl(row[C.BOSH - 1]);
    if (q.summaIzoh === 'YOQ' && b.faol)
      tekshiruv.push({ raqam: raqam, fio: fio, muammo: 'Oylik to\'lov yozilmagan va "' + row[C.TARIF - 1] + '" tarifining narxi Tariflar\'da yo\'q — bazaviy 0 hisoblandi', summa: '' });
    if (boshagan) {
      izoh.push("xodim bo'shagan " + sanaMatn(boshagan));
      if (fio && b.faol) {
        var xb = xOl(fio, jshRow);
        xb.boshagan = sanaMatn(boshagan);
        tekshiruv.push({ raqam: raqam, fio: fio, muammo: "⚠️ Egasi bo'shagan (" + sanaMatn(boshagan) + '), raqam hali faol — undan ushlab bo\'lmasligi mumkin. ' +
          'Raqamni o\'chiring ("O\'chirilgan sana") yoki yangi egasini yozing', summa: jamiR });
      }
    }
    if (fi && bo.faol && itogo - bo.toliq < -1 && !(ochir && ochir <= oldOhir)) {
      izoh.push('faktura bazaviydan kam (' + yaxlit(itogo) + ')');
      tekshiruv.push({ raqam: raqam, fio: fio, muammo: 'Fakturada bazaviydan kam: ' + yaxlit(itogo) + ' < ' + bo.toliq +
        ' — tarif arzonlashgan bo\'lsa "✏️ Tarif va xizmat" orqali (o\'sha sanadan) kiriting, farq keyingi oyda qaytariladi', summa: yaxlit(itogo - bo.toliq) });
    }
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
    if (faktura && bu) {
      if (!fi && bo.faol && !ochir) tekshiruv.push({ raqam: raqam, fio: fio, muammo: oyNomi(oldingi) + ' fakturasida yo\'q', summa: '' });
      if (fi && fi.tarif && tarifKalit(fi.tarif) !== tarifKalit(row[C.TARIF - 1]))
        tekshiruv.push({ raqam: raqam, fio: fio, muammo: 'Tarif farqi: bazada "' + row[C.TARIF - 1] + '", fakturada "' + fi.tarif + '"', summa: '' });
      if (fi && ochir && ochir < oldBosh)
        tekshiruv.push({ raqam: raqam, fio: fio, muammo: "O'chirilgan (" + sanaMatn(ochir) + "), lekin fakturada hali bor", summa: yaxlit(itogo) });
      else if (fi && !bo.faol)
        tekshiruv.push({ raqam: raqam, fio: fio, muammo: 'Fakturada bor, lekin faollashtirilgan sana ' + oyNomi(oldingi) +
          ' dan keyin (' + (bo.izoh || '') + ') — qo\'shimcha hisoblanmadi. Sanani tekshiring', summa: yaxlit(itogo) });
    }
    if (fio && ogohlantirishmi(row[C.BAZADA - 1]) && !boshagan && !ochir && row[C.ISTISNO - 1] !== true)
      tekshiruv.push({ raqam: raqam, fio: fio, muammo: '🔔 ' + row[C.BAZADA - 1] + ' (xodimlar bazasi bo\'yicha)', summa: jamiR });
    if (row[C.IZOH - 1]) izoh.push(String(row[C.IZOH - 1]));

    if (!fio && !jamiR) return;
    if (jamiR === 0 && b.summa === 0 && qosh === 0 && !fi) return;
    tafsilot.push({ raqam: raqam, fio: fio, tarif: row[C.TARIF - 1], baza: yaxlit(ber.baza), itogo: fi ? yaxlit(itogo) : '',
      bazaOld: fi ? bo.toliq : '', qosh: yaxlit(ber.qosh), tuz: yaxlit(ber.tuz), jami: jamiR, izoh: izoh.join('; ') });
    jami.baza += ber.baza; jami.qosh += ber.qosh; jami.tuz += ber.tuz; jami.itogo += fi ? itogo : 0; jami.bazaOld += fi ? bo.toliq : 0;
  });

  Object.keys(fR).forEach(function (r) {
    if (!korilgan[r]) tekshiruv.push({ raqam: r, fio: fR[r].fio || '', muammo: 'Fakturada bor, Raqamlar varag\'ida yo\'q (' + fR[r].tarif + ')', summa: yaxlit(fR[r].itogo) });
  });

  // O'tgan oydan qolgan xodim qarzi (xodim foydasiga) — shu oy ushlanmasidan ayiriladi
  qarzlar.forEach(function (z) { xOl(z.fio, z.jsh).oldQarz += z.qarz; });
  var jamiQarz = 0, jamiOldQarz = 0;
  var xodimlar = Object.keys(xodim).map(function (k) {
    var x = xodim[k];
    var oq = yaxlit(x.oldQarz || 0);
    var sof = yaxlit(x.jami + oq), qarz = 0;
    if (sof < 0) { qarz = sof; sof = 0; arxiv.push([oy, 'qarz', x.jsh || '', x.fio, 0, 0, 0, qarz, '', '']); }
    if (x.boshagan) x.izoh.push('⚠️ xodim bo\'shagan ' + x.boshagan);
    if (oq) x.izoh.push('o\'tgan oydan xodimga qarz: ' + oq);
    if (qarz) x.izoh.push('xodimga qarz keyingi oyga o\'tadi: ' + qarz);
    jamiQarz += qarz; jamiOldQarz += oq;
    return { fio: x.fio, jsh: x.jsh, raqamlar: x.raqamlar, baza: yaxlit(x.baza), qosh: yaxlit(x.qosh), tuz: yaxlit(x.tuz), oldQarz: oq,
      jami: sof, qarz: qarz, izoh: x.izoh.join('; '), boshagan: x.boshagan };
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
  return o.replace(/[^A-Z\s]/g, '')
    .replace(/KH/g, 'X').replace(/H/g, 'X').replace(/DJ/g, 'J').replace(/Q/g, 'K').replace(/W/g, 'V').replace(/Y/g, '')
    .replace(/([A-Z])\1+/g, '$1')
    .replace(/\s+/g, ' ').trim();
}

function jshNorm(x) {
  var s = String(x === null || x === undefined ? '' : x).replace(/\D/g, '');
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
 * → {ishlaydi:{kalit:{fio,jsh,joy}}, jsh:{jsh:kalit}, boshagan:{kalit:{fio,sana,joy}}, uch, soni}
 */
function bazaTahlil(varaqlar) {
  var b = { ishlaydi: {}, jsh: {}, boshagan: {}, uch: {}, soni: 0 };
  function ishlaydi(fio, jsh, joy) {
    var k = ismKalit(fio);
    if (!k || k.split(' ').length < 2 || /^VAKANT|SAKRASHENI/i.test(k)) return;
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
        var ozi = false;
        if (cI && v[r][cI.c]) {
          var m = String(v[r][cI.c]).match(/^\s*(.+?)\s+(\d{1,2}[.,]\d{1,2}[.,]\d{4})\s*(?:yil\w*\s*)?dan\s+bo\W?shadi/i);
          if (m) {
            boshagan(m[1], m[2].replace(/,/g, '.'), joy);
            ozi = ismKalit(m[1]) === ismKalit(v[r][h.c]); // izohdagi odam shu qatorning o'zi — u ishlamaydi
          }
        }
        if (!ozi) ishlaydi(v[r][h.c], cJ ? jshNorm(v[r][cJ.c]) : '', joy);
      }
    } else if (tur === 'dekret') {
      var hd = sarlavhaTop_(head, /^Dekretchi F\.?I\.?Sh/i);
      for (var r2 = hd.r + 1; r2 < v.length; r2++) {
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

/**
 * Raqam egasining bazadagi holati: {holat:'Bor'|"Bo'shagan dd.mm.yyyy"|"Bazada yo'q", jsh, aniq}
 * aniq=true — JSHSHIR yoki to'liq ism bo'yicha topildi (taxminiy 3 so'z bo'yicha emas)
 */
function xodimHolati(fio, jsh, baza) {
  if (!String(fio || '').trim()) return { holat: EGASI_YOQ };
  var j = jshNorm(jsh);
  if (j && baza.jsh[j]) return { holat: BAZADA_BOR, jsh: j, aniq: true };
  var k = ismKalit(fio);
  if (baza.ishlaydi[k]) return { holat: BAZADA_BOR, jsh: baza.ishlaydi[k].jsh || '', aniq: true };
  var w = k.split(' ');
  if (w.length >= 3 && baza.uch[w.slice(0, 3).join(' ')]) {
    var t = baza.ishlaydi[baza.uch[w.slice(0, 3).join(' ')]];
    return { holat: BAZADA_BOR, jsh: t.jsh || '', aniq: false };
  }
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


// =====================================================================
//   O'RNATISH — yangi (bo'sh) Google Sheet'ga tizimni noldan o'rnatish
//   Menyu: 📱 Ucell hisob → 🧩 O'rnatish (yangi jadval)
//   Mavjud ma'lumotlarga TEGMAYDI. Kodda shaxsiy ma'lumot yo'q.
// =====================================================================

var STANDART_BAZALAR = [
  ['Ishchi-xizmatchilar (Kadrlar)', ''],
  ['Professor-o\'qituvchilar (PPS)', '']
];

function varaqTartibi_() { return [SH.BELL, SH.NUM, SH.HIST, SH.EGA, SH.SERV, SH.USHL, SH.TARIFF, SH.INV, SH.BASE, SH.ARXIV]; }

/** Fayllar birlashtirilgani uchun endi tekshiruv kerak emas (eski chaqiruvlar buzilmasin deb qoldirildi) */
function kodTekshir_() {}

function ornatish() {
  var ui = SpreadsheetApp.getUi();
  var ss = SpreadsheetApp.getActive();
  var javob = ui.alert('🧩 O\'rnatish',
    'Bu jadvalga Ucell ushlanma tizimi o\'rnatiladi:\n' +
    '• varaqlar: ' + varaqTartibi_().join(', ') + '\n' +
    '• standart tariflar, formatlar, kunlik avtomatik tekshiruv\n\n' +
    'Mavjud ma\'lumotlar o\'chirilmaydi. Davom etamizmi?', ui.ButtonSet.YES_NO);
  if (javob !== ui.Button.YES) return;

  // 1. Hamma varaqlar (sarlavhalari bilan) — tartiblashdan OLDIN
  varaqOlish_(ss, SH.NUM, NUM_HEADERS);
  varaqOlish_(ss, SH.HIST, HIST_HEADERS);
  varaqOlish_(ss, SH.EGA, EGA_HEADERS);
  varaqOlish_(ss, SH.SERV, SERV_HEADERS);
  varaqOlish_(ss, SH.USHL, USHL_HEADERS);
  varaqOlish_(ss, SH.TARIFF, ['Tarif', 'Oylik narx']);
  varaqOlish_(ss, SH.INV, INV_HEADERS);
  varaqOlish_(ss, SH.BASE, BASE_HEADERS);
  varaqOlish_(ss, SH.ARXIV, ARXIV_HEADERS);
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

  // 6. Formatlar, ranglar, kunlik trigger
  sozlash();
}

/**
 * Boshqa fayldan raqamlar va egalarini (xodimlarni) ko'chiradi. Mavjud raqamlar takrorlanmaydi.
 * Manba boshqa "Ucell ushlanma" jadvali bo'lsa — qo'shimcha varaqlar ham to'liq ko'chiriladi.
 */
function raqamlarniImport() {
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
  var narxlar = tariflarXaritasi_(ss);
  var jami = [], xabar = [];
  manbaVaraqlar.forEach(function (sh) {
    if (sh.getLastRow() < 2) return;
    var res = importQatorlari(sh.getDataRange().getValues(), bor, function (t) { var x = narxlar[tarifKalit(t)]; return x === undefined ? null : x; });
    if (res.topilmadi) return;
    jami = jami.concat(res.qatorlar);
    xabar.push(sh.getName() + ': ' + res.qatorlar.length + ' ta raqam' + (res.takror ? ' (' + res.takror + ' tasi allaqachon bor)' : ''));
  });
  if (!jami.length && !tizim) { ui.alert('Yangi raqam topilmadi.\n' + (xabar.join('\n') || 'Faylda "Nomer/Raqam" ustuni topilmadi.')); return; }

  if (jami.length) {
    var start = oxirgiRaqamQatori_(num) + 1;
    qatorlarYetarli_(num, start + jami.length);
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
    [[SH.HIST, HIST_HEADERS], [SH.EGA, EGA_HEADERS], [SH.SERV, SERV_HEADERS], [SH.USHL, USHL_HEADERS], [SH.ARXIV, ARXIV_HEADERS], [SH.INV, INV_HEADERS]]
      .forEach(function (x) {
        var m = src.getSheetByName(x[0]), d = ss.getSheetByName(x[0]) || varaqOlish_(ss, x[0], x[1]);
        if (!m || m.getLastRow() < 2) return;
        if (d.getLastRow() > 1) { xabar.push(x[0] + ': o\'tkazib yuborildi (bu jadvalda allaqachon ma\'lumot bor)'); return; }
        var v = m.getRange(2, 1, m.getLastRow() - 1, x[1].length).getValues();
        if (x[0] === SH.INV) v = v.map(function (r) { r[1] = davrMatn(r[1]) || r[1]; return r; });
        if (x[0] === SH.ARXIV) v = v.map(function (r) { r[0] = davrMatn(r[0]) || r[0]; r[9] = davrMatn(r[9]); return r; });
        qatorlarYetarli_(d, v.length + 1);
        d.getRange(2, 1, v.length, 1).setNumberFormat('@');
        if (x[0] === SH.INV) d.getRange(2, 2, v.length, 1).setNumberFormat('@');
        if (x[0] === SH.ARXIV) { d.getRange(2, 3, v.length, 1).setNumberFormat('@'); d.getRange(2, 10, v.length, 1).setNumberFormat('@'); }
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
  var hq = head[hR.r].map(function (x) { return x.toLowerCase(); });
  var xarita = NUM_HEADERS.map(function (h) { return hq.indexOf(h.toLowerCase()); });
  // "Oxirgi qo'shimcha" ustuni hisobdan keyin "Qo'shimcha (Noyabr 2025)" deb qayta nomlanadi
  if (xarita[C.QOSHIMCHA - 1] < 0) xarita[C.QOSHIMCHA - 1] = hq.findIndex(function (x) { return /^qo.?shimcha/.test(x); });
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
    var summa = cS >= 0 && v[r][cS] !== '' ? Number(String(v[r][cS]).replace(/\s/g, '').replace(',', '.')) : (narx ? narx(tarif) : null);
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

// Node.js testlari uchun eksport (Google Apps Script'da e'tiborsiz qoladi)
if (typeof module !== 'undefined') {
  module.exports = { raqamNorm: raqamNorm, oylikBaza: oylikBaza, fakturaParse: fakturaParse, fakturaSolishtir: fakturaSolishtir,
    hisobla: hisobla, ismKalit: ismKalit, yangiRaqamQatorlari: yangiRaqamQatorlari, bazaTahlil: bazaTahlil, xodimHolati: xodimHolati,
    varaqTuri: varaqTuri, oyQosh: oyQosh, davrMatn: davrMatn, davrMatndan: davrMatndan, egaSanada: egaSanada,
    asosiyQatorlar: asosiyQatorlar, importQatorlari: importQatorlari, C: C, BAZADA_YOQ: BAZADA_YOQ, EGASI_YOQ: EGASI_YOQ,
    NUM_HEADERS: NUM_HEADERS };
}
