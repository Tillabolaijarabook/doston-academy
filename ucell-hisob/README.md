# Ucell korporativ raqamlar: ushlanma hisobi (Google Sheets + Apps Script)

Jadval: https://docs.google.com/spreadsheets/d/1UcFr86_8bVNL3OM1SuFZWPZTxgwjFRaug3nf-zd6dwo/edit

## Kod fayllari

| Fayl | Vazifasi |
|---|---|
| `Kod.gs` | Asosiy hisob: ushlanma, fakturalar, xodimlar bazasi, 🔔 ogohlantirish, menyu |
| `Ornatish.gs` | Yangi jadvalga noldan o'rnatish va raqamlar ro'yxatini import qilish |

Ikkala fayl ham **bitta Apps Script loyihasiga** qo'yiladi.

## Mavjud jadvalga kodni yangilash

1. Jadvalda **Kengaytmalar → Apps Script** ni oching.
2. `Code.gs` (yoki eski `Kod.gs`) ichidagi hamma narsani o'chiring va yangi `Kod.gs` matnini qo'ying.
3. Chapdagi **＋ → Skript** tugmasi bilan yangi fayl oching, nomini `Ornatish` qo'ying va `Ornatish.gs` matnini joylashtiring. Saqlang.
4. Jadvalni yangilang (F5). **📱 Ucell hisob → ⚙️ Formatlarni qayta sozlash** ni bosing. Bu yangi varaqlarni va internet to'plamlarini qo'shadi.
5. Google ruxsatni **qayta** so'raydi, chunki Excel'ni o'girish uchun Drive'ga yozish ruxsati qo'shildi. **Allow** ni bosing.

## Boshqa odamga yangidan o'rnatish

1. U odamning Google akkauntida **yangi bo'sh Google Sheet** yarating.
2. **Kengaytmalar → Apps Script** ni oching va `Kod.gs` hamda `Ornatish.gs` ni yuqoridagidek qo'ying.
3. ⚙️ **Loyiha sozlamalari → Vaqt zonasi**ni `(GMT+05:00) Tashkent` qiling.
4. Jadvalni yangilang (F5). **📱 Ucell hisob → 🧩 O'rnatish (yangi jadval)** ni bosing va Google ruxsatini bering.
5. O'rnatish quyidagilarni o'zi bajaradi:
   - barcha varaqlarni yaratadi;
   - standart Ucell tariflari va internet to'plamlarini yozadi;
   - xodimlar bazalarining (Kadrlar, PPS) havolasini so'raydi;
   - formatlarni va kunlik tekshiruvni sozlaydi;
   - raqamlar va ularning egalarini (xodimlarni) ko'chirishni taklif qiladi.
6. Ko'chirish ikki xil bo'ladi:
   - Manba **boshqa Ucell ushlanma jadvali** bo'lsa, hammasi to'liq ko'chiriladi: raqamlar, egalari, sanalar, ✓ belgilar, JSHSHIR, tarif tarixi, xizmatlar, ushlanmasin davrlari, arxiv, fakturalar va baza havolalari.
   - Manba **oddiy ro'yxat** bo'lsa, *Nomer/Raqam*, *Tarif*, *FIO* ustunlari olinadi. Oylik to'lov Tariflar varag'idan qo'yiladi.
7. Xodimlar bazalari va faktura papkasi o'sha akkauntga **ulashilgan** bo'lishi kerak. Ko'ruvchi huquqi yetarli.

Kodda shaxsiy ma'lumot yo'q: raqam, ism, havola yoki email yozilmagan. Hammasi o'rnatilgandan keyin jadvalning o'ziga kiritiladi.

## Varaqlar

| Varaq | Nima uchun |
|---|---|
| 🔔 Ogohlantirishlar | Raqami hali faol, lekin bo'shagan, bazada yo'q yoki **egasi aniqlanmagan** raqamlar |
| Raqamlar | Asosiy baza: raqam, egasi, tarif, oylik to'lov, sanalar, *Ushlanmasin* ✓, JSHSHIR |
| Tarif tarixi | Tarif summasi o'zgargan sanalar. Kun bo'yicha hisob shu varaqdan olinadi |
| Qo'shimcha xizmatlar | Internet to'plami va boshqa xizmatlar: raqam, summa, qaysi oydan, necha oyga |
| Ushlanmasin davrlari | ✓ qo'yilgan kun va olingan kun. Shu davrda pul hisoblanmaydi |
| Tariflar | **A:B** ustunlarida tariflar va narxlar, **D:E** ustunlarida internet to'plamlari va narxlar |
| Fakturalar | Yuklangan Ucell fakturalari |
| Xodimlar bazasi | Kadrlar va PPS bazalarining havolalari |
| Ushlanma arxivi | Har oy qancha ushlangani. Keyingi oy tuzatishi va qarz shu varaqdan hisoblanadi |
| Ushlanma YYYY-MM | **Natija**: har bir xodimdan qancha ushlanishi |
| Tafsilot YYYY-MM | Raqamlar bo'yicha tafsilot va ⚠️ tekshiruv ro'yxati |

## Menyu (📱 Ucell hisob)

| Tugma | Vazifasi |
|---|---|
| 💰 Oylik ushlanmani hisoblash | Oyni so'raydi va Ushlanma hamda Tafsilot varaqlarini yaratadi |
| 📤 Faktura yuklash (Excel) | Kompyuterdan .xlsx tanlanadi. Fayl Drive'ga yuklanadi, Google Sheets'ga o'giriladi va Fakturalar varag'iga qo'shiladi. Fakturada bor, Raqamlarda yo'q raqamlar avtomatik qo'shiladi |
| ✏️ Tarif va xizmat | **Tarifni almashtirish**: yangi tarif va qaysi sanadan. **Xizmat qo'shish**: internet to'plami, summa, qaysi sanadan va necha oyga |
| 🔍 Fakturani raqamlar bo'yicha solishtirish | Har bir raqam uchun bazadagi tarif va oylik to'lov fakturadagi bilan solishtiriladi. Natija **Faktura tekshiruvi YYYY-MM** varag'iga yoziladi. Faktura yuklanganda bu tekshiruv **avtomatik** bajariladi |
| ➕ Yangi raqam qo'shish | Raqam, egasi, tarif va faollashtirilgan sana |
| 🔄 Barcha ma'lumotlarni yangilash | Bo'sh oylik to'lovlarni Tariflar varag'idan to'ldiradi, egasiz raqamlarni belgilaydi, 🔔 ro'yxatini yangilaydi |
| 👥 Xodimlar bazasini tekshirish | Kadrlar va PPS bazalari bilan solishtiradi |
| 📥 Raqamlarni import qilish | Raqamlar va egalarini boshqa fayldan ko'chiradi |

Raqamlar varag'ida tarif yozilsa yoki bir nechta qatorga **nusxalab qo'yilsa**, oylik to'lov o'zi chiqadi. Mavjud raqamning tarifi almashtirilsa, summa yangilanadi va o'zgarish Tarif tarixi varag'iga yoziladi, sanasi bugungi kun bo'ladi.

## Hisob qoidasi

**Dekabr ushlanmasi** quyidagilar yig'indisi:

1. Dekabr oyining to'lovi: tarif va ro'yxatdagi qo'shimcha xizmatlar.
2. Noyabr fakturasidagi ortiqcha summa: `ИТОГО` dan noyabr to'lovi ayiriladi.
3. Noyabr tuzatishi: noyabr qayta hisoblanadi va o'shanda ushlangan summa ayiriladi.
4. O'tgan oydan qolgan xodim qarzi, agar bo'lsa.

- **Chegirma** (`Скидки`) hisobga olinmaydi. Faqat to'liq summa olinadi.
- **Yangi raqam** ulangan oyida kun bo'yicha hisoblanadi. Toza raqam ham shunday.
- **Tarif o'zgarsa**, o'zgargan kungacha eski narx, o'sha kundan boshlab yangi narx kun bo'yicha olinadi.
- **Qo'shimcha xizmat** ko'rsatilgan oylarning har birida to'liq summa bilan olinadi. Muddat tugagach, o'zi to'xtaydi. Faktura hisobida bu summa ikki marta olinmaydi.
- **O'chirilgan oyida** to'liq oy olinadi.
- **Ushlanmasin** ✓ qo'yilgan kundan ✓ olingan kungacha hech narsa hisoblanmaydi: tarif ham, xizmat ham, faktura qo'shimchasi ham. Davr oy o'rtasida boshlansa yoki tugasa, kun bo'yicha hisoblanadi.
- **Tarif arzonlashsa**, keyingi oyda o'tgan oy qayta hisoblanadi va ortiqcha ushlangan summa ayiriladi. Ayirma ushlanmadan katta bo'lsa, qolgani **xodimga qarz** bo'lib keyingi oyga o'tadi.
- **Fakturada** `Услуги` summasi tarif va ro'yxatdagi xizmatlardan katta bo'lsa, **📶 xabar** chiqadi. Summa to'plam narxiga aniq mos kelsa, ehtimoliy internet to'plami ham ko'rsatiladi.
- **Egasi aniqlanmagan** raqamdan hech kimdan ushlanmaydi. Summasi tekshiruv ro'yxatida ko'rinadi.

## Bo'shagan xodim (🔔)

**Xodimlar bazasi** varag'iga ikkita baza ulangan:

| Baza | Qaysi varaqlar o'qiladi | Qanday aniqlanadi |
|---|---|---|
| Ishchi-xizmatchilar (Kadrlar) | Asosiy baza, RJ, Innovatsiya, Muzey, Harbiy Markaz (sarlavhada "Ism Sharifi" bo'lgan varaqlar), Dekretchilar, 🔗 Yagona xodimlar | Ismi bor qator: **ishlaydi**. Izox ustunidagi *"FIO 21.10.2026 dan bo'shadi"* yozuvi: **bo'shagan**, o'sha sana bilan |
| Professor-o'qituvchilar (PPS) | Ishlashga YYYY-YYYY | JAMI SHTAT > 0 bo'lsa: **ishlaydi**. 0 bo'lsa: **bo'shagan**, oxirgi stavka o'zgargan sana bilan |

Quyidagi varaqlar o'qilmaydi, chunki ularda eski xodimlar ham bor: Tarix, O'tgan yil, Tekshiruv, Vakantlar, Svod va boshqalar.

- Xodim biror joyda ishlayotgan bo'lsa, **Bor** deb olinadi. Bu boshqa lavozimdan bo'shagan bo'lsa ham shunday.
- Natija Raqamlar varag'ining **J ustuni**ga yoziladi: `Bor`, `Bo'shagan 21.10.2026` yoki `Bazada yo'q`. Topilgan xodimning JSHSHIRi **M ustuni**ga yoziladi. Keyingi tekshiruvlarda JSHSHIR bo'yicha solishtiriladi, shuning uchun ism yozilishi farq qilsa ham topiladi.
- `Bor` bo'lmagan va raqami hali faol xodimlar **🔔 Ogohlantirishlar** varag'iga chiqadi. *Bo'shagan sana* (G) yoki *O'chirilgan sana* (F) yozilsa, xodim ro'yxatdan chiqadi.
- Ism-sharif o'rniga lavozim yozilgan qatorlarga *Bazada tekshirilmasin* (I ustuni) ✓ belgisini qo'ying. Masalan: "Rektor", "Moliya ishlari prorektor".
- Baza har kuni soat 07:00 da avtomatik tekshiriladi. Qo'lda tekshirish uchun: **🔔 → Qayta tekshirish**.
- **Yangi o'quv yili**da (masalan "Shtatlar jadvali baza 2027-2028") faqat Xodimlar bazasi varag'idagi havolani almashtiring. Kod o'zgarmaydi.

## Boshqa akkaunt yoki boshqa kompyuterda ishlatish

Skript jadvalning ichida turadi va Google serverida ishlaydi, shuning uchun kompyuter muhim emas. Muhimi, **qaysi Google akkaunt** ishlatishi.

1. **Ucell jadvali**ni o'sha akkauntga **Muharrir** huquqi bilan ulashing. Yoki o'sha akkauntda *Fayl → Nusxa yaratish* qiling. Nusxa skriptni ham o'zi bilan oladi.
2. **Ikkala xodimlar bazasi**ni ham o'sha akkauntga ulashing. **Ko'ruvchi** huquqi yetarli. Busiz skript bazani o'qiy olmaydi, *Xodimlar bazasi → Holat* ustunida ❌ chiqadi.
3. **Fakturalar** papkasini ham ulashing. Kamida faktura fayllarini ko'ra olishi kerak.
4. O'sha akkauntda **📱 Ucell hisob → ⚙️ Sozlash** ni bir marta bosing. Har bir akkaunt Google ruxsatini o'zi beradi. Kunlik avtomatik tekshiruv ham shu akkauntga o'rnatiladi.
5. Apps Script vaqt zonasi **Tashkent** bo'lishi kerak. Nusxa yaratilganda u ham ko'chadi.

Kodda akkaunt, email yoki fayl ID yozilmagan. Barcha havolalar jadvalning o'zida, *Xodimlar bazasi* va *Fakturalar* varaqlarida saqlanadi.

## Bir martalik ko'chirish (`BirMartalik_Kochirish.gs`)

Eski Excel fayldagi **"Noyabr uchun"** varag'idan raqamlar va ularning egalarini Raqamlar varag'iga ko'chirish uchun:

1. Apps Script'da **＋ → Скрипт** orqali `BirMartalik_Kochirish` nomli fayl oching, kodni qo'ying va saqlang.
2. Jadvalni yangilang (F5). Yuqorida **📥 Ko'chirish** menyusi paydo bo'ladi. Uni bosing va Excel faylni tanlang.
3. Izohlardan quyidagilar avtomatik olinadi:
   - *O'chirilgan sana*: "15,10,2026 yildan o'chirildi", "dan to'xtatildi", "nomiga o'tirildi" kabi izohlardan.
   - *Faollashtirilgan sana*: "yangi ulandi" izohidan.
   - *Ushlanmasin* ✓: "USHLANMASIN", "ushlamaslik" izohlaridan.
   - Noyabrda 0 bo'lgan qatorlar ham hisobga olinadi.
4. Tekshirish kerak bo'lgan qatorlar sariq rangda ko'rsatiladi.
5. Ko'chirib bo'lgach, bu faylni Apps Script'dan **o'chiring**. Menyudagi tugma ham o'zi yo'qoladi.

Varaq nomi va oyni fayl boshidagi `KOCHIRISH_VARAQ` va `KOCHIRISH_OY` qatorlarida o'zgartirish mumkin.
