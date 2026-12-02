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

// Standart Ucell tariflari (o'rnatishda Tariflar varag'i bo'sh bo'lsa yoziladi; keyin jadvalda o'zgartiriladi)
var STANDART_TARIFLAR = [
  ['Для Бизнеса 25', 25000], ['Для Бизнеса 35', 35000], ['Для Бизнеса 45', 45000], ['Для Бизнеса 65', 65000],
  ['Для Бизнеса 80', 80000], ['Для Бизнеса 100', 100000], ['For Business 25', 25000], ['For Business 45', 45000],
  ['For Business 150', 150000], ['Voice of Business', 20000], ['Biznes ovozi', 20000], ['M2M Humo', 9500],
  ['Maqsad 50', 50000], ['Maqsad Lite PO', 35000], ['Maqsad Pro PO', 70000], ['Maqsad Max PO', 100000],
  ['Vatanparvar 30', 35000], ['Manager', 30000], ['Smart Business XS', 36000], ['MIB S', 50000],
  ['Internet 1', 35000], ['3 Гига', 25000], ['15 Гига', 50000]
];

var STANDART_BAZALAR = [
  ['Ishchi-xizmatchilar (Kadrlar)', ''],
  ['Professor-o\'qituvchilar (PPS)', '']
];

// Funksiya — chunki Apps Script fayllarni ro'yxat tartibida yuklaydi va SH (Kod.gs) hali aniqlanmagan bo'lishi mumkin
function varaqTartibi_() { return [SH.BELL, SH.NUM, SH.HIST, SH.TARIFF, SH.INV, SH.BASE]; }

function ornatish() {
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
  if (tar.getLastRow() < 2) tar.getRange(2, 1, STANDART_TARIFLAR.length, 2).setValues(STANDART_TARIFLAR);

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

  // 6. Formatlar, ranglar, kunlik trigger (Kod.gs → sozlash)
  sozlash();

  // 7. Raqamlarni import qilish taklifi
  var num = ss.getSheetByName(SH.NUM);
  if (num.getLastRow() < 2) {
    var imp = ui.alert('Raqamlar ro\'yxati bo\'sh',
      'Mavjud raqamlar ro\'yxatini (Google Sheets yoki Drive\'dagi Excel) hozir yuklaymizmi?\n' +
      'Faylda kamida "Nomer/Raqam" ustuni bo\'lishi kerak; "Tarif" va "FIO" ustunlari bo\'lsa ular ham olinadi.',
      ui.ButtonSet.YES_NO);
    if (imp === ui.Button.YES) raqamlarniImport();
  }
  ss.setActiveSheet(num);
}

/** Boshqa fayldagi raqamlar ro'yxatini Raqamlar varag'iga qo'shadi (mavjud raqamlar takrorlanmaydi) */
function raqamlarniImport() {
  var ui = SpreadsheetApp.getUi();
  var ss = SpreadsheetApp.getActive();
  var p = ui.prompt('📥 Raqamlarni import qilish',
    'Raqamlar ro\'yxati joylashgan fayl havolasini qo\'ying (Google Sheets yoki Drive\'dagi .xlsx).\n' +
    'Ustunlar sarlavhasi bo\'yicha topiladi: Nomer/Raqam, Tarif, FIO, (ixtiyoriy) Summa, Faollashtirilgan sana.',
    ui.ButtonSet.OK_CANCEL);
  if (p.getSelectedButton() !== ui.Button.OK || !p.getResponseText().trim()) return;

  var id = idAjrat_(p.getResponseText().trim());
  if (!id) { ui.alert('Havola noto\'g\'ri'); return; }
  var file = DriveApp.getFileById(id);
  if (file.getMimeType() !== MimeType.GOOGLE_SHEETS) id = excelniOgir_(id, file.getName());
  var src = SpreadsheetApp.openById(id);

  var num = ss.getSheetByName(SH.NUM);
  var bor = {};
  if (num.getLastRow() > 1) num.getRange(2, C.RAQAM, num.getLastRow() - 1, 1).getValues()
    .forEach(function (r) { var k = raqamNorm(r[0]); if (k) bor[k] = true; });

  var jami = [], xabar = [];
  src.getSheets().forEach(function (sh) {
    if (sh.getLastRow() < 2) return;
    var res = importQatorlari(sh.getDataRange().getValues(), bor, function (t) { return tarifNarxi_(ss, t); });
    if (res.topilmadi) return;
    jami = jami.concat(res.qatorlar);
    xabar.push(sh.getName() + ': ' + res.qatorlar.length + ' ta' + (res.takror ? ' (' + res.takror + ' ta allaqachon bor)' : ''));
  });
  if (!jami.length) { ui.alert('Yangi raqam topilmadi.\n' + (xabar.join('\n') || 'Faylda "Nomer/Raqam" ustuni topilmadi.')); return; }

  var start = oxirgiRaqamQatori_(num) + 1;
  num.getRange(start, C.RAQAM, jami.length, 1).setNumberFormat('@');
  num.getRange(start, 1, jami.length, NUM_HEADERS.length).setValues(jami);
  num.getRange(start, C.USHLANMASIN, jami.length, 2).insertCheckboxes();
  num.getRange(start, C.SUMMA, jami.length, 1).setNumberFormat(PUL_FORMAT);
  num.getRange(start, C.FAOL, jami.length, 3).setNumberFormat(SANA_FORMAT);
  ogohlantirishniYangilash_(ss);
  ui.alert('✅ ' + jami.length + ' ta raqam qo\'shildi\n' + xabar.join('\n') +
    '\n\nKeyingi qadam: 🔔 → Qayta tekshirish (egalari xodimlar bazasida tekshiriladi).');
}

/** Drive'dagi Excel faylni Google Sheets nusxasiga o'giradi, yangi ID qaytaradi */
function excelniOgir_(id, nom) {
  var res = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '/copy?supportsAllDrives=true', {
    method: 'post', contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    payload: JSON.stringify({ mimeType: MimeType.GOOGLE_SHEETS, name: String(nom).replace(/\.xlsx?$/i, '') + ' (Google Sheets)' }),
    muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) throw new Error('Excel faylni Google Sheets\'ga o\'girib bo\'lmadi: ' + res.getContentText().slice(0, 200));
  return JSON.parse(res.getContentText()).id;
}

/**
 * Import qilinadigan varaq qiymatlari → Raqamlar qatorlari (sof funksiya, test qilinadi).
 * bor: {raqam:true} — allaqachon bor raqamlar (o'zgartiriladi), narx: tarif → summa|null
 */
function importQatorlari(v, bor, narx) {
  var head = v.slice(0, 5).map(function (r) { return r.map(function (x) { return String(x).replace(/\s+/g, ' ').trim(); }); });
  var hR = sarlavhaTop_(head, /^(nomer|raqam|номер|msisdn|telefon|tel\.? raqam)/i);
  if (!hR) return { topilmadi: true, qatorlar: [] };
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
