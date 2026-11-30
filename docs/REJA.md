# Doston Academy — Supabase'ga o'tish rejasi (v2)

> Holat: **reja** (tasdiqlash uchun). Hozirgi ishlab turgan tizim — Google Sheets + Apps Script (v11.0) va sayt v1.
> Maqsad: hamma narsa **faqat saytda**, tez (0.1–0.3 soniya), xavfsiz rollar bilan; Telegram bot — xodimlar va **ota-onalar** uchun;
> oxirida **Kelajak edu** bilan ulanish.

---

## 1. Umumiy tuzilma

```
 ┌──────────────── Sayt (GitHub Pages, bepul) ───────────────┐
 │  Admin / o'qituvchi paneli — hozirgi dizayn saqlanadi      │
 └───────────────┬────────────────────────────────────────────┘
                 │ supabase-js (to'g'ridan-to'g'ri, ~0.1–0.3 s)
 ┌───────────────▼──────────────── Supabase (bepul reja) ─────┐
 │ PostgreSQL baza  ── RLS: har kim faqat ruxsat etilganini    │
 │   jadvallar + hisob funksiyalari + hisobot ko'rinishlari    │
 │ Auth (login + parol)   PIN — baza darajasida tekshiriladi   │
 │ pg_cron (rejali ishlar)  →  Edge Functions:                 │
 │    • telegram-bot  (webhook: xodimlar + ota-onalar)         │
 │    • xabar-yubor   (navbatdagi xabarlar, rasmlar)           │
 │    • zaxira        (har kecha eksport)                      │
 │    • kelajak-edu   (keyingi bosqich)                        │
 └────────────────────────────────────────────────────────────┘
        ▲                                   ▲
  Telegram (xodim, ota-ona)        Zaxira: alohida PRIVATE repo / Google Drive
```

* **Mantiq bazada**: to'lov taqsimoti (avval eski qarz — FIFO), oylik hisob, reestr, ulush — PostgreSQL funksiyalari.
  Natija tayyor jadvallarga yoziladi → hisobotlar bir zumda chiqadi.
* **Hech narsa o'chirilmaydi**: har jadvalda `ochirilgan_vaqt` (yumshoq o'chirish), har o'zgarish — `amallar_jurnali` ga (kim, qachon, eski → yangi).
* Summalar bazada **so'mda** (butun son). Hozirgi "ming so'm" ko'chirishda ×1000 qilinadi.

---

## 2. Rollar va ruxsatlar

| Rol | Kim | Nimani qiladi |
|---|---|---|
| **Superadmin** | Markaz egasi | Hammasi + rollarni yaratish, ruxsatlarni berish, sozlamalar, oyni yopish |
| **Admin** (turli rollar) | Xodimlar | Faqat berilgan ruxsatlar (pastdagi ro'yxatdan belgilanadi) |
| **O'qituvchi** | Ustozlar | Faqat o'z guruhlari: davomat, vazifa, test; o'z oyligi; to'lov holati (summasiz) |
| **Ota-ona** | Telegram bot orqali | Faqat o'z farzand(lar)i natijalari va xabarnomalar |

**Ruxsatlar ro'yxati** (rolga belgilab beriladi):

| Ruxsat | Tavsif |
|---|---|
| `oquvchi.kor` / `oquvchi.boshqar` | O'quvchilarni ko'rish / qo'shish, tahrirlash, "Ketgan" qilish |
| `guruh.boshqar` | Guruh, dars jadvali, o'qituvchi biriktirish |
| `davomat.hammasi` | Har qanday guruh jurnalini belgilash |
| `tolov.qabul` | To'lov qabul qilish |
| `tolov.tuzat` | To'lovni bekor qilish / tuzatish (izoh bilan, o'chirilmaydi) |
| `moliya.kor` | Statistika, hisobotlar, qarzdorlar summalari |
| `narx.boshqar` | Narx, chegirma, oldingi qarz |
| `oylik.berish` | O'qituvchiga oylik berish |
| `oqituvchi.boshqar` | O'qituvchilar, ulush % |
| `reestr.boshqar` | Reestr ma'lumotlari, Kelajak edu |
| `xodim.boshqar` | Xodimlar, loginlar, rollar |
| `bot.xabar` | Ota-onalarga ommaviy xabar |
| `oy.yopish` | Oyni yopish (summalarni muzlatish) |
| `sozlamalar` | Tizim sozlamalari |

**Tayyor rollar** (o'zgartirsa bo'ladi):

| Rol | Ruxsatlari |
|---|---|
| Bosh admin | hammasi (rollardan tashqari) |
| Kassir | `tolov.qabul`, `oquvchi.kor`, `moliya.kor` (faqat qarzdorlar) |
| O'quv bo'limi | `oquvchi.boshqar`, `guruh.boshqar`, `davomat.hammasi` |
| Reestr mas'uli | `reestr.boshqar`, `oquvchi.kor` |

* Admin rolini **fan** (yoki keyinchalik filial) bo'yicha cheklash mumkin: masalan, faqat Ingliz tili.
* Superadmin istalgan xodim **"sifatida"** ko'ra oladi (hozirgidek).
* **Kirish**: login + parol (bir marta) → har N daqiqada **PIN**. PIN baza darajasida tekshiriladi: muddati o'tsa, so'rovlar rad etiladi.

---

## 3. Baza tuzilmasi (asosiy jadvallar)

**Tashkilot va xodimlar**
| Jadval | Asosiy ustunlar |
|---|---|
| `fanlar` | id, nom (Matematika, Ingliz tili), id_harf (M, I) |
| `xodimlar` | id, auth_id, login, ism, telefon, telegram_id, rol_id, faol, pin_xesh |
| `rollar`, `rol_ruxsat` | rol nomi; ruxsatlar ro'yxati; fan cheklovi |
| `oqituvchi_ulush` | xodim_id, ulush_foiz, reestr_ulush_foiz, qaysi oydan (tarix saqlanadi) |
| `sozlamalar` | kalit → qiymat (PIN muddati, reestr narxi, yaxlitlash, bot soatlari…) |

**O'quv jarayoni**
| Jadval | Asosiy ustunlar |
|---|---|
| `guruhlar` | id, fan_id, nom, oqituvchi_id, dars_kunlari, vaqt, holat |
| `oquvchilar` | id, **kod** (M-1001 — hozirgi ID saqlanadi), fish, tugilgan_sana, ota_ona_tel, qo'shimcha tel, reestr (ha/yo'q) |
| `azolik` | oquvchi_id, guruh_id, **boshlanish**, **tugash**, holat (Faol/Ketgan) — hozirgi "Guruh tarixi" |
| `darslar` | id, guruh_id, sana, holat (rejada / o'tildi / bekor), ochilgan_vaqt |
| `davomat` | dars_id, oquvchi_id, **keldi**, **vazifa**, belgilagan, vaqt, manba (sayt / kelajak_edu) |
| `testlar` | id, guruh_id, sana, max_ball, nomi |
| `test_ballari` | test_id, oquvchi_id, ball |

**Moliya**
| Jadval | Asosiy ustunlar |
|---|---|
| `narxlar` | oquvchi_id, oydan_boshlab, narx, chegirma_foiz |
| `oldingi_qarz` | oquvchi_id, summa (minus — avans) |
| `tolovlar` | id, oquvchi_id, sana, summa, usul (Naqd, Karta, Click, Payme, O'tkazma, Davlat, Zarar), izoh, qabul_qildi, bekor_qilingan |
| `oylik_hisob` *(avtomatik)* | oquvchi_id, oy, summa, guruh_id, oqituvchi_id, turi (oddiy / reestr), yopilgan |
| `tolov_taqsimot` *(avtomatik)* | tolov_id, oy, summa, oqituvchi_id, ulush, ulush_oyi |
| `oyliklar` | oqituvchi_id, sana, qaysi_oy, summa, izoh, xabar_holati |
| `oy_yopish` | oy, yopgan, vaqt (yopilgan oy summalari boshqa o'zgarmaydi — hozirgi "Arxiv") |

**Reestr va Kelajak edu**
| Jadval | Asosiy ustunlar |
|---|---|
| `reestr_malumot` | oquvchi_id, jshshir (PINFL), hujjat seriya/raqam, kelajak_edu_id, to'garak kodi, holat |
| `reestr_davomat_tashqi` | oquvchi_id, sana, keldi, manba, import_vaqti |

**Ota-onalar va bot**
| Jadval | Asosiy ustunlar |
|---|---|
| `ota_onalar` | id, telegram_id, telefon, ism, til, faol |
| `ota_ona_farzand` | ota_ona_id, oquvchi_id, tasdiqlangan, usul (telefon / taklif kodi) |
| `bot_sozlama` | ota-ona qaysi xabarlarni olishni xohlaydi |
| `xabar_navbat` | kimga, turi, matn/rasm, holat, urinishlar |
| `amallar_jurnali` | kim, jadval, amal, eski, yangi, vaqt |

**Avtomatik hisob (bazadagi funksiyalar)** — o'quvchining narxi, guruh tarixi, to'lovi yoki reestr davomati o'zgarsa, faqat **o'sha o'quvchi** qayta hisoblanadi (millisekundlar):
1. `oylik_hisob`: butun oy faol — to'liq narx (chegirma yaxlitlanadi); oy o'rtasida kelgan/ketgan — darslar soniga mutanosib; ketgan oyi — 0; reestr — narx × kelgan ÷ rejadagi darslar.
2. `tolov_taqsimot`: avval eski qarz, keyin eng eski oy (FIFO); ortgani — avans; o'qituvchi ulushi faqat tushgan puldan, o'sha oyni o'qitgan ustozga.
3. Ketgan o'quvchining to'lanmagan qarzi — avtomatik zarar.

> Bular hozirgi Moliya v11.0 qoidalari bilan **aynan bir xil** bo'lishi shart. Ko'chirishdan keyin har o'quvchi va o'qituvchi summasi solishtiriladi (6-bo'lim).

---

## 4. Sayt bo'limlari va hisobotlar

**Hozirgilar (saqlanadi, tezlashadi):**
bosh sahifa ("Diqqat talab qiladi" bilan), guruhlar, davomat jurnali (keldi / vazifa / test), o'quvchilar va o'quvchi kartasi, reestr (ishlangan / prognoz / maksimal, yo'qotilgan summa), to'lovlar, qarzdorlar, o'qituvchilar va oylik, xodimlar, sozlamalar, amallar jurnali, qidiruv (Ctrl K), tun/kun rejimi, telefon ko'rinishi.

**Yangi:**
* **Rollar** sahifasi — rol yaratish, ruxsat belgilash.
* **Oyni yopish** — oy summalarini muzlatish (tasdiq bilan); yopilgan oyni faqat superadmin ochadi.
* **To'lovni bekor qilish** — o'chirilmaydi, "bekor qilingan" deb belgilanadi (sababi bilan).
* **To'lov cheki** — ota-onaga Telegram orqali (avtomatik) va chop etish.
* **Ota-onalar** sahifasi — kim ulangan, kim ulanmagan, taklif kodi / QR, ommaviy xabar.
* **Excel'ga yuklab olish** — har jadval va hisobotdan.

**Hisobotlar ro'yxati:**
| Hisobot | Tavsif |
|---|---|
| Oylik moliya | O'qituvchilar bo'yicha: kutilma / to'landi / to'lanmadi / % ; kassa usullar bo'yicha; eski qarzdan tushgan; zarar |
| O'qituvchilar hisob-kitobi | Oldingi qoldiq + ulush (oddiy / reestr) − berildi = berishi kerak |
| Qarzdorlar | Guruh bo'yicha, oylar bo'yicha, qo'ng'iroq uchun telefon bilan |
| Kunlik / haftalik kassa | Kun, usul, qabul qilgan xodim bo'yicha |
| O'quvchi natijalari | Davomat %, vazifa %, test %, umumiy %, o'tgan oyga nisbatan o'sish |
| Guruh reytingi | Guruhlar o'rtasida o'rtacha natija va davomat |
| Reestr | Ishlangan, prognoz, maksimal, yo'qotilgan; davlatdan tushgan; ota-ona ulushi (agar bo'lsa) |
| Kelgan-ketganlar | Oy / hafta bo'yicha, ketganlar davomati va qarzi bilan |
| Dinamika | Oylar bo'yicha tushum, o'quvchi soni, davomat |
| Amallar jurnali | Kim nima o'zgartirdi (filtrlar bilan) |

---

## 5. Telegram bot (yangi)

Bitta bot, kim yozganiga qarab ikki xil menyu ko'rsatadi.

**Xodimlar uchun** (hozirgi funksiyalar saqlanadi):
* Test natijasi (guruh bo'yicha), oylik hisobot, oy yakuni.
* Kunlik xulosa, ketma-ket 2 dars qoldirganlar.
* Qarz eslatmasi kunlari, haftalik hisobot (ketganlar), o'qituvchiga "oylik berildi" xabari.
* Rasmli hisobotlar: 1-bosqichda chiroyli formatlangan matn, keyin rasm (Edge Function'da PNG chiziladi).

**Ota-onalar uchun:**
* **Ulanish**: botga /start → "📱 Telefon raqamni yuborish" tugmasi. Raqam bazadagi ota-ona telefoniga mos kelsa — farzand(lar)i avtomatik ulanadi. Telegram raqamni o'zi tasdiqlaydi, shuning uchun soxta raqam yuborib bo'lmaydi.
* Mos kelmasa — admin bergan **taklif kodi / QR** orqali.
* Bir ota-onada bir nechta farzand bo'lsa — hammasi bitta ro'yxatda.

| Menyu | Nima ko'rsatadi |
|---|---|
| 📊 Natijalar | Shu oy: davomat %, vazifa %, test ballari, umumiy %, guruhdagi o'rni (ixtiyoriy) |
| 📅 Davomat | Oxirgi darslar: keldi / kelmadi / vazifa |
| 📝 Testlar | Har test bali va maksimal ball |
| 💳 To'lov | Shu oy to'landimi, qarz bormi (summasini ko'rsatish — sozlamaga bog'liq) |
| ☎️ Bog'lanish | Markaz va o'qituvchi telefoni |

**Avtomatik xabarlar** (ota-ona sozlamadan o'chirib qo'ya oladi):
* ❗ Farzandingiz bugun darsga kelmadi (dars belgilangach).
* 📝 Test natijasi.
* 📈 Oylik hisobot kartasi (oy oxirida).
* ✅ To'lov qabul qilindi (chek).
* ⏰ To'lov eslatmasi (belgilangan kunlarda).

Rejali ishlar `pg_cron` orqali bajariladi (masalan, kunlik xulosa 19:00 da). Xabarlar navbat orqali yuboriladi: Telegram cheklovlariga mos, xato bo'lsa qayta uriniladi.

---

## 6. Ma'lumotlarni ko'chirish

1. **O'qish**: 3 ta Google jadvaldan (Matematika, Ingliz tili, Moliya) — barcha ko'rinadigan va yashirin varaqlar:
   * o'quvchilar va guruh tarixi;
   * guruh varaqlaridagi har bir ☑ (davomat / vazifa), test ballari, Test jadvali;
   * narxlar oylar bo'yicha, chegirma, oldingi qarz;
   * barcha to'lovlar, berilgan oyliklar, o'qituvchi ulushlari;
   * Arxiv (yopilgan oylar summalari).
2. **Yozish**: Supabase'ga, ID lar saqlanadi (M-1001, I-1034).
3. **Solishtirish** (eng muhim qadam): har o'quvchining qarzi / avansi / zarari va har o'qituvchining "berishi kerak" summasi **Moliya bilan tiyinigacha** bir xil chiqishi kerak. Farq bo'lsa — ro'yxat chiqariladi va tuzatiladi.
4. **Ma'lum muammolar** ko'chirishda tuzatiladi: bo'sh guruhli tarix, narxi yo'q o'quvchilar, M-1038 sanasi va h.k. — ro'yxat sizga tasdiq uchun beriladi.

---

## 7. Kelajak edu (oxirgi bosqich)

**Maqsad**: reestr o'quvchilar davomatini Kelajak edu'dagi Face ID belgilaridan olish; o'z davomatimiz bilan farqlarni ko'rsatish.

**Bazada hozirdan tayyorlanadi**: `reestr_malumot` (JSHSHIR, hujjat, kelajak_edu_id) va `reestr_davomat_tashqi`; sozlamada manba: **sayt** yoki **Kelajak edu**.

**Ulash yo'llari** (imkon tartibida):
1. **Rasmiy API** — Kelajak edu'dan so'rash (xat yuborish kerak bo'lishi mumkin).
2. **Eksport fayl** (Excel / CSV) bo'lsa — saytga yuklash, o'zi taqsimlaydi.
3. **Brauzer qo'shimchasi** — admin o'z akkauntida Kelajak edu sahifasini ochganda davomatni o'qib, bizning bazaga yuboradi. Avval Kelajak edu foydalanish qoidalariga zid emasligini tekshirish kerak.
4. Hech biri bo'lmasa — reestr davomati saytda alohida belgilanadi (hozirgidek).

**Hisobot**: "Kelajak edu vs sayt farqlari" — bizda kelgan, u yerda kelmagan (yoki aksincha). Bu pul yo'qotishning oldini oladi.

---

## 8. Xavfsizlik va zaxira

* **RLS**: o'qituvchi bazadan ham faqat o'z guruhlarini oladi; ota-ona faqat o'z farzandini (bot server orqali); maxfiy kalitlar faqat Supabase'da (saytda va GitHub'da emas).
* **Parollar**: Supabase Auth; PIN xeshlangan; 5 marta xato — qayta login.
* **Zaxira**: bepul rejada avtomatik zaxira yo'q → har kecha to'liq eksport **alohida yopiq (private) repo**ga yoki Google Drive'ga; 30 kun saqlanadi.
* **Bepul reja**: 7 kun hech kim kirmasa loyiha pauzaga tushadi (kundalik ishlatishda muammo emas). Kerak bo'lsa keyin Pro ($25/oy) — kundalik zaxira bilan.

---

## 9. Bosqichlar

| # | Bosqich | Natija |
|---|---|---|
| 0 | Tayyorgarlik | Yangi GitHub akkaunt + repo, Supabase loyihasi (Frankfurt), maxfiy kalitlar xavfsiz forma orqali |
| 1 | Baza | Jadvallar, rollar va ruxsatlar, RLS, jurnal, hisob funksiyalari + testlar |
| 2 | Ko'chirish | Barcha ma'lumot Supabase'da, Moliya bilan solishtirish hisoboti |
| 3 | Sayt v2 | Hozirgi sahifalar Supabase'da + rollar, oyni yopish, to'lovni bekor qilish, Excel eksport |
| 4 | Bot v2 | Xodimlar xabarlari (hozirgilar) + ota-onalar bo'limi |
| 5 | Parallel ishlatish | 1–2 hafta: Google jadvallar faqat o'qish uchun; farqlar tekshiriladi; keyin to'liq o'tish |
| 6 | Kelajak edu | Yo'l aniqlangach (7-bo'lim) |
| 7 | Keyinchalik | Filiallar, rus tili, ota-ona uchun veb-sahifa, push-bildirishnomalar |

Har bosqich oxirida siz sinab ko'rasiz; keyingisiga tasdiqdan keyin o'tiladi.

---

## 10. Hal qilinishi kerak bo'lgan savollar

1. Hammasi faqat saytdami (o'qituvchilar Google jadvalni ishlatmaydi)? — *kutilmoqda*
2. Davomat ustuni darsdan 1 kun oldin ochilsinmi yoki dars kuni? — *kutilmoqda*
3. Reestr: hammasini davlat to'laydimi yoki ota-ona ham qisman to'laydimi (masalan, 80 / 20)? — *kutilmoqda*
4. Ota-ona botda **to'lov summasini** ko'rsinmi yoki faqat "to'langan / qarz bor"? — *kutilmoqda*
5. Qaysi admin rollari kerak (2-bo'limdagi tayyor rollar yetadimi)? — *kutilmoqda*
6. Filiallar bormi yoki rejadami? — *kutilmoqda*
7. Ota-onalar uchun bot tili: faqat o'zbekcha yoki rus tili ham? — *kutilmoqda*
