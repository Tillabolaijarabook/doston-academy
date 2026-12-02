# Ucell korporativ raqamlar: ushlanma hisobi (Google Sheets + Apps Script)

Jadval: https://docs.google.com/spreadsheets/d/1UcFr86_8bVNL3OM1SuFZWPZTxgwjFRaug3nf-zd6dwo/edit

## O'rnatish (bir marta)

1. Jadvalni oching: **Kengaytmalar → Apps Script**.
2. `Code.gs` ichidagi hamma narsani o'chiring va `Kod.gs` faylining butun matnini qo'ying. 💾 tugmasi bilan saqlang.
3. Chapdagi ⚙️ **Loyiha sozlamalari** bo'limida **Vaqt zonasi**ni `(GMT+05:00) Tashkent` qiling.
4. Jadvalga qayting va sahifani yangilang (F5). Yuqorida **📱 Ucell hisob** va **🔔** menyulari chiqadi.
5. **📱 Ucell hisob → ⚙️ Sozlash** ni bosing. Google ruxsat so'raydi: *Advanced → Go to (unsafe) → Allow*. Bu xavfsiz, chunki skriptni o'zingiz qo'ydingiz.

## Varaqlar

| Varaq | Nima uchun |
|---|---|
| 🔔 Ogohlantirishlar | Xodimlar bazasida topilmagan, lekin raqami hali faol xodimlar. G ustuniga *Bo'shagan sana* yoki F ustuniga *O'chirilgan sana* yozilsa, xodim bu ro'yxatdan o'zi chiqib ketadi |
| Raqamlar | Asosiy baza: raqam, egasi, tarif, oylik to'lov, faollashtirilgan / o'chirilgan / bo'shagan sana, *Ushlanmasin* belgisi, oxirgi qo'shimcha summa |
| Tarif tarixi | Tarif summasi o'zgargan sanalar. Kun bo'yicha hisob shu varaqdan olinadi |
| Tariflar | Tarif nomi va narxi. Yangi raqamga tarif tanlansa, summa avtomatik qo'yiladi |
| Fakturalar | Ucell fakturasining havolasi |
| Xodimlar bazasi | Ishchilar va o'qituvchilar ro'yxatlarining havolalari |
| Ushlanma YYYY-MM | **Natija**: xodimlar bo'yicha qancha ushlanadi |
| Tafsilot YYYY-MM | Raqamlar bo'yicha tafsilot va oxirida ⚠️ tekshiruv ro'yxati |

## Har oy nima qilinadi

1. Ucell fakturasini (.xlsx) Google Drive'ga yuklang. Havolasini **Fakturalar** varag'ining A ustuniga qo'ying. Excel fayl bo'lsa, skript uni o'zi Google Sheets'ga o'giradi.
2. **📱 Ucell hisob → 💰 Oylik ushlanmani hisoblash** ni bosing va oyni yozing, masalan `2026-12`.
3. **Ushlanma 2026-12** varag'idagi summa buxgalteriyaga beriladi.

## Hisob qoidasi

**Dekabr ushlanmasi = dekabrning bazaviy to'lovi + noyabr fakturasidagi qo'shimchalar**

- Qo'shimcha summa: noyabr fakturasidagi `ИТОГО начисления` dan noyabrning bazaviy to'lovi ayiriladi. Natija manfiy chiqsa, 0 olinadi.
- Chegirma (`Скидки`) hisobga olinmaydi, faqat to'liq summa olinadi.
- **Yangi raqam** (toza raqam ham): ulangan oyida kun bo'yicha hisoblanadi. Masalan, 24-avgustda ulansa: 8/31 kun.
- **Tarif o'zgarsa**: eski summa o'zgargan kungacha, yangi summa o'zgargan kundan boshlab kun bo'yicha hisoblanadi va ikkalasi qo'shiladi. Buning uchun **✏️ Tarifni o'zgartirish** menyusidan foydalaning. Raqamlar varag'ida summani qo'lda o'zgartirsangiz ham tarix yoziladi, lekin sana "bugun" bo'lib qoladi. Kerak bo'lsa, Tarif tarixi varag'ida sanani tuzating.
- **O'chirilgan oyida** to'liq oy olinadi. Keyingi oydan bazaviy to'lov olinmaydi, faqat oxirgi faktura qo'shimchasi olinadi.
- **Ushlanmasin** ✓ belgilangan raqamdan ushlanmaydi. Summa izohda ko'rinadi.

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
