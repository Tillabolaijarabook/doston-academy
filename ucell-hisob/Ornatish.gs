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
function varaqTartibi_() { return [SH.BELL, SH.NUM, SH.HIST, SH.SERV, SH.USHL, SH.TARIFF, SH.INV, SH.BASE, SH.ARXIV]; }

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
      'Raqamlar va ularning egalarini (xodimlarni) hozir ko\'chiramizmi?\n\n' +
      '• Boshqa "Ucell ushlanma" jadvali bo\'lsa — raqamlar, egalari, sanalar, tarif tarixi, xizmatlar, ushlanmasin davrlari, ' +
      'arxiv va baza havolalari to\'liq ko\'chiriladi.\n' +
      '• Oddiy ro\'yxat (Google Sheets yoki Excel) bo\'lsa — "Nomer/Raqam", "Tarif", "FIO" ustunlari olinadi.',
      ui.ButtonSet.YES_NO);
    if (imp === ui.Button.YES) raqamlarniImport();
  }
  ss.setActiveSheet(num);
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
