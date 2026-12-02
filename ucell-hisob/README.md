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

- **Xodimlar bazasi** varag'iga ishchilar va o'qituvchilar ro'yxatining havolasini qo'ying. Varaq nomi bo'sh qolsa, fayldagi barcha varaqlar o'qiladi.
- Skript ro'yxatdagi barcha ismlarni o'qiydi. Ustunlar tartibi muhim emas: *Familiya / Ism / Sharif* alohida ustunlarda bo'lsa ham, lotin yoki kirill yozuvida bo'lsa ham ishlaydi.
- Qatorda "bo'shagan" yoki "uvol" so'zi bo'lsa, o'sha xodim bo'shagan hisoblanadi.
- Baza har kuni soat 07:00 da avtomatik tekshiriladi. Qo'lda tekshirish uchun: **🔔 → Qayta tekshirish**.
- Ism-sharifi bazada bo'lmaydigan raqamlar uchun (masalan "Moliya ishlari prorektor") *Bazada tekshirilmasin* ✓ belgisini qo'ying.
