/* API: Apps Script web app bilan aloqa. Token — localStorage da; PIN muddati o'tsa server "PIN" qaytaradi.
   Tezlik uchun: oxirgi javoblar qurilmada saqlanadi (sahifa darhol ochiladi), server "eski" desa —
   fonda "qur" so'rovi yuboriladi va tayyor bo'lgach sahifa jim yangilanadi. */
(function () {
  const CFG = window.DA_CONFIG || {};
  const DEMO = !CFG.API_URL || /[?&]demo=1/.test(location.search);
  const LS = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { } }
  };
  const holat = { token: LS.get("da_token"), sifatida: LS.get("da_sifatida") || "" };

  // ------------------------------------------------ Qurilmadagi kesh (xotira + localStorage)
  const KS = "da_kesh_v2";
  let kesh = {};
  try { kesh = JSON.parse(LS.get(KS) || "{}") || {}; } catch (e) { kesh = {}; }
  let saqlaT = null;
  const keshSaqla = () => {
    clearTimeout(saqlaT);
    saqlaT = setTimeout(() => {
      let s = JSON.stringify(kesh);
      // 3 MB dan oshsa — eng eskilari o'chiriladi
      while (s.length > 3e6 && Object.keys(kesh).length > 1) {
        const eski = Object.keys(kesh).sort((a, b) => kesh[a].t - kesh[b].t)[0];
        delete kesh[eski]; s = JSON.stringify(kesh);
      }
      LS.set(KS, s);
    }, 400);
  };
  const keshTozala = () => { kesh = {}; LS.set(KS, null); };

  function xato(xabar, kod) { const e = new Error(xabar); e.kod = kod || ""; return e; }

  async function yubor(q) {
    if (DEMO) return window.DA_DEMO.ish(q);
    let r;
    try {
      r = await fetch(CFG.API_URL, { method: "POST", body: JSON.stringify(q), redirect: "follow" });
    } catch (e) { throw xato("Internet yoki server bilan aloqa yo'q. Qayta urinib ko'ring.", "TARMOQ"); }
    if (!r.ok) throw xato("Server xatosi: " + r.status, "TARMOQ");
    let j;
    try { j = await r.json(); } catch (e) { throw xato("Server javobi noto'g'ri (API havolasi to'g'rimi?)", "TARMOQ"); }
    return j;
  }

  // so'rov: PIN / kirish kerak bo'lsa — App ga aytadi, PIN kiritilgach o'zi qayta yuboradi
  async function soro(amal, p, opt) {
    opt = opt || {};
    const q = Object.assign({ amal, token: holat.token, sifatida: holat.sifatida || undefined }, p || {});
    const j = await yubor(q);
    if (j.ok) {
      if (opt.kesh) { kesh[opt.kesh] = { t: Date.now(), j }; keshSaqla(); }
      if (j.eski) setTimeout(() => API.qur(), 50);
      return j;
    }
    if (j.kod === "KIRISH") { API.chiqdi(); throw xato(j.xato, "KIRISH"); }
    if ((j.kod === "PIN" || j.kod === "PIN_ORNAT") && API.pinKerak && !opt.pinsiz) {
      await API.pinKerak(j.kod);           // foydalanuvchi PIN kiritguncha kutadi
      return soro(amal, p, opt);
    }
    throw xato(j.xato || "Xato", j.kod);
  }

  // Fonda qayta hisoblash — bir vaqtda bittasi. Tugagach onYangi() (joriy sahifa jim yangilanadi)
  let qurV = null, yana = false;
  function qur(majbur) {
    if (qurV) { if (majbur) yana = true; return qurV; }
    if (API.onQur) API.onQur(true);
    qurV = (async () => {
      try {
        let j = await yubor({ amal: "qur", token: holat.token, majbur: !!majbur });
        // boshqa so'rov hisoblayotgan bo'lsa — biroz kutib tekshiramiz
        for (let i = 0; i < 6 && j && j.ok && j.band; i++) { await new Promise(r => setTimeout(r, 5000)); j = await yubor({ amal: "qur", token: holat.token }); }
        return j;
      } catch (e) { return null; }
      finally {
        qurV = null;
        if (API.onQur) API.onQur(false);
        if (API.onYangi) API.onYangi();
        if (yana) { yana = false; setTimeout(() => qur(true), 100); }
      }
    })();
    return qurV;
  }

  const API = {
    DEMO,
    get token() { return holat.token; },
    get sifatida() { return holat.sifatida; },
    setSifatida(v) { holat.sifatida = v || ""; LS.set("da_sifatida", v || null); },
    kesh(k) { return kesh[k] && kesh[k].j; },
    keshVaqt(k) { return kesh[k] && kesh[k].t; },
    keshTozala,
    // Saytdan nimadir yozildi: serverda fonda qayta hisoblanadi, keyin sahifa yangilanadi
    ozgardi() { qur(true); },
    qur,
    pinKerak: null,
    onChiqdi: null, onQur: null, onYangi: null,
    async kirish(login, parol) {
      const j = await yubor({ amal: "kirish", login, parol });
      if (!j.ok) throw xato(j.xato, j.kod);
      if (LS.get("da_login") !== login) keshTozala();      // boshqa foydalanuvchi — eski kesh kerak emas
      holat.token = j.token; LS.set("da_token", j.token); LS.set("da_login", login);
      LS.set("da_pin_vaqt", String(Date.now()));
      return j;
    },
    async pin(pin) {
      const j = await yubor({ amal: "pin", token: holat.token, pin });
      if (!j.ok) { if (j.kod === "KIRISH") API.chiqdi(); throw xato(j.xato, j.kod); }
      LS.set("da_pin_vaqt", String(Date.now()));
      return j;
    },
    async pinOrnat(yangiPin, parol) {
      const j = await yubor({ amal: "pinOrnat", token: holat.token, yangiPin, parol });
      if (!j.ok) { if (j.kod === "KIRISH") API.chiqdi(); throw xato(j.xato, j.kod); }
      LS.set("da_pin_vaqt", String(Date.now()));
      return j;
    },
    async chiqish() { try { await yubor({ amal: "chiqish", token: holat.token }); } catch (e) { } API.chiqdi(); },
    chiqdi() { holat.token = null; LS.set("da_token", null); keshTozala(); if (API.onChiqdi) API.onChiqdi(); },
    pinVaqt() { return Number(LS.get("da_pin_vaqt") || 0); },
    soro,
    LS
  };
  window.API = API;
})();
