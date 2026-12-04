// Ucell.gs dagi sof funksiyalar testi:  node apps-script/ucell/test.js
var assert = require('assert');
var fs = require('fs'), path = require('path'), Module = require('module');
var mod = new Module(path.join(__dirname, 'Ucell.gs'));
mod._compile(fs.readFileSync(path.join(__dirname, 'Ucell.gs'), 'utf8'), path.join(__dirname, 'Ucell.gs'));
var U = mod.exports;
var C = U.C;

function qator(o) {
  var r = new Array(U.NUM_HEADERS.length).fill('');
  r[C.RAQAM - 1] = o.raqam; r[C.FIO - 1] = o.fio || ''; r[C.TARIF - 1] = o.tarif || 'T';
  r[C.SUMMA - 1] = o.summa === undefined ? 30000 : o.summa;
  r[C.FAOL - 1] = o.faol || ''; r[C.OCHIR - 1] = o.ochir || ''; r[C.BOSH - 1] = o.bosh || '';
  r[C.USHLANMASIN - 1] = !!o.ushl; r[C.ISTISNO - 1] = false; r[C.BAZADA - 1] = o.bazada || 'Bor';
  r[C.JSHSHIR - 1] = o.jsh || '';
  return r;
}
function faktura(davr, L) {
  var r = {};
  L.forEach(function (x) { r[x[0]] = { tarif: 'T', itogo: x[1], usl: null, fio: '' }; });
  return { davr: davr, raqamlar: r };
}
function xodim(n, fio) { return n.xodimlar.filter(function (x) { return x.fio === fio; })[0]; }
var testlar = 0;
function t(nom, fn) { fn(); testlar++; console.log('✓ ' + nom); }

// ---------- davr ----------
t('davrMatn: Date, matn, turli formatlar', function () {
  assert.strictEqual(U.davrMatn(new Date(2026, 10, 1)), '2026-11');
  assert.strictEqual(U.davrMatn('2026-11'), '2026-11');
  assert.strictEqual(U.davrMatn('2026-1'), '2026-01');
  assert.strictEqual(U.davrMatn('11.2026'), '2026-11');
  assert.strictEqual(U.davrMatn('01.11.2026'), '2026-11');
  assert.strictEqual(U.davrMatn('Noyabr 2026'), '2026-11');
  assert.strictEqual(U.davrMatn('Ноябрь 2026'), '2026-11');
  assert.strictEqual(U.davrMatn(''), '');
  assert.strictEqual(U.davrMatn('2026-13'), '');
  assert.strictEqual(U.davrMatn('salom'), '');
});

t('fakturaParse: davr Date katakda / matnda / yo\'q', function () {
  var tana = [['MSISDN', 'Тарифный план', 'ИТОГО'], ['998901234567', 'T', '35 000,50']];
  var f1 = U.fakturaParse([['Расчетный период', new Date(2026, 10, 1), new Date(2026, 10, 30)]].concat(tana));
  assert.strictEqual(f1.davr, '2026-11');
  assert.strictEqual(f1.raqamlar['998901234567'].itogo, 35000.5);
  var f2 = U.fakturaParse([['Расчетный период: 01.10.2026 - 31.10.2026']].concat(tana));
  assert.strictEqual(f2.davr, '2026-10');
  var f3 = U.fakturaParse([['Расчётный период', 'Ноябрь 2026']].concat(tana));
  assert.strictEqual(f3.davr, '2026-11');
  var f4 = U.fakturaParse(tana); // davr yo'q — xato emas, oyni foydalanuvchi tanlaydi
  assert.strictEqual(f4.davr, null);
});

// ---------- oddiy hisob ----------
t('oddiy oy: bazaviy + qo\'shimcha', function () {
  var R = [qator({ raqam: '998901111111', fio: 'Aliyev Ali', faol: '01.01.2026' })];
  var n = U.hisobla(R, [], faktura('2026-11', [['998901111111', 42000]]), '2026-12', {});
  assert.strictEqual(n.jami.baza, 30000);
  assert.strictEqual(n.jami.qosh, 12000);
  assert.strictEqual(n.jami.jami, 42000);
});

// ---------- qayta berilgan raqam ----------
t('o\'chirilib boshqaga berilgan raqam: faktura yangi egaga', function () {
  var R = [
    qator({ raqam: '998902222222', fio: 'Eski Egasi', faol: '01.01.2025', ochir: '15.03.2025' }),
    qator({ raqam: '998902222222', fio: 'Yangi Egasi', faol: '01.06.2026' })
  ];
  var n = U.hisobla(R, [], faktura('2026-11', [['998902222222', 50000]]), '2026-12', {});
  assert.strictEqual(xodim(n, 'Yangi Egasi').jami, 50000);
  assert.ok(!xodim(n, 'Eski Egasi'));
  assert.ok(!n.tekshiruv.some(function (x) { return /takrorlangan|marta/.test(x.muammo); }));
});

// ---------- tuzatish ----------
t('tarif orqaga sanadan arzonlashdi: 2 oy farqi qaytariladi', function () {
  var R = [qator({ raqam: '998903333333', fio: 'Karimov Karim', faol: '01.01.2026', summa: 20000 })];
  var tarix = [['998903333333', '01.10.2026', 'T', 30000, 'T', 20000]];
  var arx = [
    ['2026-10', 'raqam', '998903333333', 'Karimov Karim', 30000, 0, 0, 30000, '', ''],
    ['2026-11', 'raqam', '998903333333', 'Karimov Karim', 30000, 0, 0, 30000, '', '']
  ];
  var n = U.hisobla(R, tarix, null, '2026-12', { arxivRows: arx });
  assert.strictEqual(n.jami.tuz, -20000);
  assert.strictEqual(n.jami.baza, 20000);
  assert.strictEqual(n.jami.jami, 0); // dekabr 20000 − qaytarilgan 20000
});

t('tuzatish ikki marta qaytarilmaydi', function () {
  var R = [qator({ raqam: '998903333333', fio: 'Karimov Karim', faol: '01.01.2026', summa: 20000 })];
  var tarix = [['998903333333', '01.10.2026', 'T', 30000, 'T', 20000]];
  var arx = [
    ['2026-10', 'raqam', '998903333333', 'Karimov Karim', 30000, 0, 0, 30000, '', ''],
    ['2026-11', 'raqam', '998903333333', 'Karimov Karim', 30000, 0, 0, 30000, '', ''],
    ['2026-12', 'raqam', '998903333333', 'Karimov Karim', 20000, 0, -20000, 0, '', ''],
    ['2026-12', 'tuz', '998903333333', 'Karimov Karim', 0, 0, -10000, -10000, '', '2026-10'],
    ['2026-12', 'tuz', '998903333333', 'Karimov Karim', 0, 0, -10000, -10000, '', '2026-11']
  ];
  var n = U.hisobla(R, tarix, null, '2027-01', { arxivRows: arx });
  assert.strictEqual(n.jami.tuz, 0);
});

t('eski arxiv (tuzatish "raqam" qatorida) to\'g\'ri o\'qiladi', function () {
  var R = [qator({ raqam: '998903333333', fio: 'Karimov Karim', faol: '01.01.2026' })];
  var arx = [
    ['2026-10', 'raqam', '998903333333', 'Karimov Karim', 25000, 0, 0, 25000, '', ''],
    ['2026-11', 'raqam', '998903333333', 'Karimov Karim', 30000, 0, 5000, 35000, '', ''] // eski: 5000 — oktabr tuzatishi
  ];
  var n = U.hisobla(R, [], null, '2026-12', { arxivRows: arx });
  assert.strictEqual(n.jami.tuz, 0);
});

t('Ushlanmasin ✓ sanasiz: o\'tgan oy puli qaytarib berilmaydi', function () {
  var R = [qator({ raqam: '998904444444', fio: 'Olimov Olim', faol: '01.01.2026', ushl: true })];
  var arx = [['2026-11', 'raqam', '998904444444', 'Olimov Olim', 30000, 0, 0, 30000, '', '']];
  var n = U.hisobla(R, [], null, '2026-12', { arxivRows: arx });
  assert.strictEqual(n.jami.tuz, 0);
});

t('Ushlanmasin 15-noyabrdan: 16 kun qaytariladi', function () {
  var R = [qator({ raqam: '998904444444', fio: 'Olimov Olim', faol: '01.01.2026', ushl: true })];
  var arx = [['2026-11', 'raqam', '998904444444', 'Olimov Olim', 30000, 0, 0, 30000, '', '']];
  var n = U.hisobla(R, [], null, '2026-12', { arxivRows: arx, ushlRows: [['998904444444', '15.11.2026', '']] });
  assert.strictEqual(n.jami.tuz, -16000);
  assert.strictEqual(n.jami.jami, 0);
  assert.strictEqual(n.jami.qarz, -16000); // xodimga qarz keyingi oyga
});

// ---------- egasi ----------
t('egasi almashdi: o\'tgan oy qo\'shimchasi eski egasidan', function () {
  var R = [qator({ raqam: '998905555555', fio: 'Yangi Xodim', faol: '01.01.2026' })];
  var ega = [['998905555555', 'Eski Xodim', 'Yangi Xodim', '01.12.2026']];
  var n = U.hisobla(R, [], faktura('2026-11', [['998905555555', 45000]]), '2026-12', { egaRows: ega });
  assert.strictEqual(xodim(n, 'Eski Xodim').jami, 15000);
  assert.strictEqual(xodim(n, 'Yangi Xodim').jami, 30000);
});

t('egasi aniqlanmagan: keyin egasi yozilsa bazaviy va qo\'shimcha ushlanadi', function () {
  var R0 = [qator({ raqam: '998906666666', fio: '', faol: '' })];
  var n1 = U.hisobla(R0, [], faktura('2026-10', [['998906666666', 40000]]), '2026-11', {});
  assert.strictEqual(n1.jami.jami, 0);
  assert.strictEqual(n1.jami.egasiz, 40000);
  var arx = n1.arxiv.map(function (r) { return r; });
  var R1 = [qator({ raqam: '998906666666', fio: 'Topildi Egasi', faol: '' })];
  var n2 = U.hisobla(R1, [], faktura('2026-11', [['998906666666', 30000]]), '2026-12', { arxivRows: arx });
  var x = xodim(n2, 'Topildi Egasi');
  assert.strictEqual(x.baza, 30000);
  assert.strictEqual(x.tuz, 30000);   // noyabr bazaviysi
  assert.strictEqual(x.qosh, 10000);  // oktabr fakturasidagi qo'shimcha
});

// ---------- bo'shagan ----------
t('bo\'shagan xodim: tekshiruvda chiqadi va belgilanadi', function () {
  var R = [qator({ raqam: '998907777777', fio: 'Ketgan Xodim', faol: '01.01.2026', bosh: '10.11.2026' })];
  var n = U.hisobla(R, [], null, '2026-12', {});
  assert.ok(n.tekshiruv.some(function (x) { return /bo'shagan/.test(x.muammo); }));
  assert.strictEqual(xodim(n, 'Ketgan Xodim').boshagan, '10.11.2026');
});

// ---------- summa bo'sh ----------
t('oylik to\'lov bo\'sh: Tariflar narxi olinadi, yo\'q bo\'lsa ogohlantiradi', function () {
  var R = [qator({ raqam: '998908888888', fio: 'A B', faol: '01.01.2026', summa: '', tarif: 'Maqsad 50' }),
    qator({ raqam: '998908888889', fio: 'C D', faol: '01.01.2026', summa: '', tarif: 'Nomalum' })];
  var n = U.hisobla(R, [], null, '2026-12', { narxlar: { 'MAQSAD 50': 50000 } });
  assert.strictEqual(xodim(n, 'A B').baza, 50000);
  assert.ok(n.tekshiruv.some(function (x) { return x.raqam === '998908888889' && /Oylik to'lov yozilmagan/.test(x.muammo); }));
});

// ---------- JSHSHIR ----------
t('bir xil ismli ikki xodim JSHSHIR bilan ajratiladi', function () {
  var R = [qator({ raqam: '998909000001', fio: 'Aliyev Ali', faol: '01.01.2026', jsh: '12345678901234' }),
    qator({ raqam: '998909000002', fio: 'Aliev Ali', faol: '01.01.2026', jsh: '43210987654321' })];
  var n = U.hisobla(R, [], null, '2026-12', {});
  assert.strictEqual(n.xodimlar.length, 2);
  var R2 = [qator({ raqam: '998909000001', fio: 'Aliyev Ali', faol: '01.01.2026', jsh: '12345678901234' }),
    qator({ raqam: '998909000002', fio: 'Aliev Ali', faol: '01.01.2026' })];
  assert.strictEqual(U.hisobla(R2, [], null, '2026-12', {}).xodimlar.length, 1);
});

// ---------- xodimlar bazasi ----------
t('kadr: izohda o\'zi bo\'shagan bo\'lsa — ishlaydi deb olinmaydi', function () {
  var v = [['Ism Sharifi', 'JSHIR', 'Izox']];
  for (var i = 0; i < 3; i++) v.push(['Xodim' + i + ' Familiya', '', '']);
  v.push(['Ketgan Odam', '', 'Ketgan Odam 01.11.2026 dan bo\'shadi']);
  var b = U.bazaTahlil([{ fayl: 'f', nom: 'Asosiy baza', values: v }]);
  assert.strictEqual(U.xodimHolati('Ketgan Odam', '', b).holat, "Bo'shagan 01.11.2026");
  assert.strictEqual(U.xodimHolati('Xodim1 Familiya', '', b).holat, 'Bor');
});

t('xodimHolati: 3 so\'z bo\'yicha taxminiy topilsa aniq=false', function () {
  var v = [['Ism Sharifi', 'JSHIR', 'Izox'], ['Karimov Karim Karimovich', '11112222333344', '']];
  var b = U.bazaTahlil([{ fayl: 'f', nom: 'Asosiy baza', values: v }]);
  var r = U.xodimHolati('Karimov Karim Karimovich o\'g\'li', '', b);
  assert.strictEqual(r.holat, 'Bor');
  assert.strictEqual(r.aniq, false);
  assert.strictEqual(U.xodimHolati('Karimov Karim Karimovich', '', b).aniq, true);
});

t('fakturaSolishtir: qayta berilgan raqam faol qator bilan solishtiriladi', function () {
  var R = [qator({ raqam: '998902222222', fio: 'Eski', faol: '01.01.2025', ochir: '15.03.2025' }),
    qator({ raqam: '998902222222', fio: 'Yangi', faol: '01.06.2026' })];
  var f = faktura('2026-11', [['998902222222', 30000]]);
  f.raqamlar['998902222222'].usl = 30000;
  var s = U.fakturaSolishtir(f, R, {});
  assert.strictEqual(s.qatorlar.length, 1);
  assert.strictEqual(s.qatorlar[0].fio, 'Yangi');
  assert.strictEqual(s.qatorlar[0].holat, '✅');
});

console.log('\nHammasi o\'tdi: ' + testlar + ' ta test');
