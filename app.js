(function () {
  var KEY = "chehel-rooz-v2";
  var MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
  var HIJRI_MONTHS = ["محرم", "صفر", "ربیع‌الاول", "ربیع‌الثانی", "جمادی‌الاول", "جمادی‌الثانی", "رجب", "شعبان", "رمضان", "شوال", "ذی‌القعده", "ذی‌الحجه"];
  var WEEKDAYS = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];
  var WEEKDAY_SHORT = ["ی", "د", "س", "چ", "پ", "ج", "ش"];
  var SUGGESTIONS = ["دعای توسل", "دعای فرج", "نماز شب", "صلوات"];
  var WEEKDAY_SURAHS = {
    6: { surah: 48, name: "سوره فتح" },
    0: { surah: 36, name: "سوره یس" },
    1: { surah: 56, name: "سوره واقعه" },
    2: { surah: 55, name: "سوره الرحمن" },
    3: { surah: 72, name: "سوره جن" },
    4: { surah: 67, name: "سوره ملک" },
    5: { surah: 32, name: "سوره سجده" }
  };
  var BUILTINS = [
    { id: "ashura", title: "زیارت عاشورا", kind: "ashura" },
    { id: "shastqaf", title: "دعای شصت قاف", kind: "shastqaf" },
    { id: "weekday", title: "سورهٔ روز هفته", kind: "weekday" },
    { id: "ziqadah-sunday", title: "غسل و نماز یکشنبهٔ ذی‌القعده", kind: "salat" },
    { id: "jawad-wednesday", title: "نماز هدیه به امام جواد (ع)", kind: "salat" },
    { id: "istikhara", title: "نماز استخاره", kind: "salat" },
    { id: "parents-thursday", title: "نماز والدین", kind: "salat" },
    { id: "bahjat-thursday", title: "نماز حاجت پنجشنبه آیت‌الله بهجت", kind: "salat" },
    { id: "jafar-friday", title: "نماز جعفر طیار", kind: "salat" },
    { id: "friday-between", title: "نماز بین نماز ظهر و عصر جمعه", kind: "salat" }
  ];
  var FONT_STEPS = [1, 1.15, 1.3, 1.45, 1.6, 1.75];

  var state = loadState();
  var storageOk = true;
  var selectedDate = null;
  var focusId = null;
  var trToken = 0;
  var toastTimer = 0;
  var player = { audio: new Audio(), token: 0, itemId: null, index: -1, playing: false, cancel: null };

  function faNum(n) {
    return String(n).replace(/\d/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹"[d]; });
  }

  function el(tag, attrs, kids) {
    var node = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (key) {
      var value = attrs[key];
      if (value == null || value === false) return;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key.indexOf("on") === 0 && typeof value === "function") node.addEventListener(key.slice(2).toLowerCase(), value);
      else node.setAttribute(key, value === true ? "" : String(value));
    });
    (kids || []).forEach(function (child) {
      if (child == null || child === false) return;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    });
    return node;
  }

  function isoLocal(date) {
    date = date || new Date();
    var m = String(date.getMonth() + 1).padStart(2, "0");
    var d = String(date.getDate()).padStart(2, "0");
    return date.getFullYear() + "-" + m + "-" + d;
  }

  function parseISO(iso) {
    var p = iso.split("-").map(Number);
    return new Date(p[0], p[1] - 1, p[2], 12, 0, 0, 0);
  }

  function addDays(iso, n) {
    var date = parseISO(iso);
    date.setDate(date.getDate() + n);
    return isoLocal(date);
  }

  function toHijriParts(date) {
    var shifted = new Date(date.getTime());
    shifted.setDate(shifted.getDate() + (state.hijriOffset || 0));
    var map = {};
    new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
      day: "numeric", month: "numeric", year: "numeric"
    }).formatToParts(shifted).forEach(function (part) {
      if (part.type !== "literal" && part.type !== "era") map[part.type] = Number(part.value);
    });
    return { hy: map.year, hm: map.month, hd: map.day };
  }

  function hijriOf(iso) {
    return toHijriParts(parseISO(iso || isoLocal()));
  }

  function formatJalali(iso, withWeekday) {
    var date = parseISO(iso);
    var j = window.jalaali.toJalaali(date.getFullYear(), date.getMonth() + 1, date.getDate());
    var core = faNum(j.jd) + " " + MONTHS[j.jm - 1] + " " + faNum(j.jy);
    return withWeekday ? WEEKDAYS[date.getDay()] + " " + core : core;
  }

  function formatHijri(iso, withWeekday) {
    var date = parseISO(iso);
    var h = hijriOf(iso);
    var core = faNum(h.hd) + " " + HIJRI_MONTHS[h.hm - 1] + " " + faNum(h.hy);
    return withWeekday ? WEEKDAYS[date.getDay()] + " " + core : core;
  }

  function monthKey(iso) {
    var h = hijriOf(iso);
    return h.hy + "-" + String(h.hm).padStart(2, "0");
  }

  function daysInHijriMonth(hy, hm) {
    var today = new Date();
    var probe = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
    for (var i = 0; i < 800; i++) {
      var h = toHijriParts(probe);
      if (h.hy === hy && h.hm === hm && h.hd === 1) break;
      probe.setDate(probe.getDate() - 1);
      if (i === 799) {
        probe = new Date();
        for (var j = 0; j < 800; j++) {
          h = toHijriParts(probe);
          if (h.hy === hy && h.hm === hm && h.hd === 1) break;
          probe.setDate(probe.getDate() + 1);
        }
        break;
      }
    }
    var startIso = isoLocal(probe);
    var dates = [];
    for (var k = 0; k < 40; k++) {
      var iso = addDays(startIso, k);
      var cur = hijriOf(iso);
      if (cur.hy !== hy || cur.hm !== hm) break;
      dates.push(iso);
    }
    return dates;
  }

  function currentMonthDates() {
    var h = hijriOf(isoLocal());
    return daysInHijriMonth(h.hy, h.hm);
  }

  function weekdayInfo(iso) {
    var day = parseISO(iso || isoLocal()).getDay();
    var info = WEEKDAY_SURAHS[day];
    return { day: day, dayName: WEEKDAYS[day], surah: info.surah, name: info.name };
  }

  function itemTitle(item, iso) {
    if (item.kind === "weekday") {
      var info = weekdayInfo(iso || isoLocal());
      return info.name + " · " + info.dayName;
    }
    return item.title;
  }

  function itemApplies(item, iso) {
    iso = iso || isoLocal();
    var weekday = parseISO(iso).getDay();
    var h = hijriOf(iso);
    if (item.id === "ziqadah-sunday") return h.hm === 11 && weekday === 0;
    if (item.id === "jawad-wednesday") return weekday === 3;
    if (item.id === "istikhara") return false;
    if (item.id === "parents-thursday" || item.id === "bahjat-thursday") return weekday === 4;
    if (item.id === "jafar-friday" || item.id === "friday-between") return weekday === 5;
    return true;
  }

  function itemsFor(iso) {
    return state.items.filter(function (item) { return itemApplies(item, iso); });
  }

  function salatPack(item) {
    if (!window.SALAT) return null;
    if (item.id === "ziqadah-sunday") return window.SALAT.ziqadah;
    if (item.id === "jawad-wednesday") return window.SALAT.jawad;
    if (item.id === "istikhara") return window.SALAT.istikhara;
    if (item.id === "parents-thursday") return window.SALAT.parents;
    if (item.id === "bahjat-thursday") return window.SALAT.bahjat;
    if (item.id === "jafar-friday") return window.SALAT.jafar;
    if (item.id === "friday-between") return window.SALAT.friday;
    return null;
  }

  function itemSurah(item, iso) {
    if (item.kind === "weekday") return weekdayInfo(iso || isoLocal()).surah;
    return item.surah;
  }

  function bookmarkKey(item, iso) {
    if (item.kind === "weekday") return "weekday-" + itemSurah(item, iso);
    return item.id;
  }

  function makeBuiltin(b) {
    return { id: b.id, title: b.title, kind: b.kind, surah: b.surah, builtin: true, done: {} };
  }

  function orderItems(items) {
    var ids = BUILTINS.map(function (b) { return b.id; });
    var built = ids.map(function (id) {
      return items.filter(function (item) { return item.id === id; })[0];
    }).filter(Boolean);
    var custom = items.filter(function (item) { return ids.indexOf(item.id) === -1; });
    return built.concat(custom);
  }

  function monthAdhkar(iso) {
    var h = hijriOf(iso || isoLocal());
    var pack = window.ADHKAR && window.ADHKAR.months && window.ADHKAR.months[h.hm];
    return pack || null;
  }

  function fridayPack() {
    return window.FRIDAY || null;
  }

  function findDhikr(id, iso) {
    var packs = [];
    var month = monthAdhkar(iso);
    if (month) packs.push(month);
    var friday = fridayPack();
    if (friday) packs.push(friday);
    for (var i = 0; i < packs.length; i++) {
      var raw = packs[i].items.filter(function (item) { return item.id === id; })[0];
      if (raw) return raw;
    }
    return null;
  }

  function isLastHijriDay(iso) {
    iso = iso || isoLocal();
    var h = hijriOf(iso);
    var dates = daysInHijriMonth(h.hy, h.hm);
    return dates.length > 0 && dates[dates.length - 1] === iso;
  }

  function resolveDhikr(dhikr) {
    if (!dhikr) return null;
    if (!dhikr.variants) return dhikr;
    var key = (state.adhkarPrefs && state.adhkarPrefs[dhikr.id]) || dhikr.defaultVariant || Object.keys(dhikr.variants)[0];
    var variant = dhikr.variants[key] || dhikr.variants[dhikr.defaultVariant] || dhikr.variants[Object.keys(dhikr.variants)[0]];
    return Object.assign({}, dhikr, {
      variantKey: key,
      target: variant.target,
      daily: variant.daily,
      lastDay: variant.lastDay,
      hint: (dhikr.hint || "") + (variant.hint ? " " + variant.hint : ""),
      variantLabel: variant.label
    });
  }

  function dhikrTarget(dhikr) {
    var d = resolveDhikr(dhikr);
    if (!d) return 0;
    if (d.mode === "check") return 1;
    return Number(d.target) || 0;
  }

  function todaySuggest(dhikr, iso) {
    var d = resolveDhikr(dhikr);
    if (!d || d.daily == null) return null;
    return isLastHijriDay(iso) && d.lastDay != null ? d.lastDay : d.daily;
  }

  function setAdhkarVariant(id, key) {
    if (!state.adhkarPrefs) state.adhkarPrefs = {};
    state.adhkarPrefs[id] = key;
    save();
    rerender();
  }

  function openExternal(url) {
    if (!url) return;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function fresh() {
    return {
      name: "",
      reminderTime: "08:00",
      remindersOn: false,
      lastNotified: "",
      fontScale: 1.2,
      showTranslation: true,
      dark: false,
      ashuraShort: false,
      welcomed: false,
      hijriOffset: -1,
      counts: {},
      adhkarPrefs: {},
      bookmark: {},
      items: BUILTINS.map(makeBuiltin)
    };
  }

  function cleanDone(done) {
    var out = {};
    if (!done || typeof done !== "object") return out;
    Object.keys(done).forEach(function (key) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(key) && done[key]) out[key] = true;
    });
    return out;
  }

  function normalize(raw) {
    var base = fresh();
    var items = Array.isArray(raw.items) ? raw.items.filter(function (item) { return item && item.id; }) : [];
    items = items.filter(function (item) { return item.id !== "mulk" && item.id !== "yasin"; });
    BUILTINS.forEach(function (b) {
      if (!items.some(function (item) { return item.id === b.id; })) items.push(makeBuiltin(b));
    });
    items.forEach(function (item) {
      var builtin = BUILTINS.filter(function (b) { return b.id === item.id; })[0];
      item.title = String((builtin ? builtin.title : item.title) || "بدون نام").trim().slice(0, 80);
      item.done = cleanDone(item.done);
      if (builtin) {
        item.builtin = true;
        item.kind = builtin.kind;
        if (builtin.surah) item.surah = builtin.surah;
        else delete item.surah;
        delete item.text;
      } else {
        item.builtin = false;
        item.kind = "custom";
        item.text = String(item.text || "").slice(0, 20000);
        delete item.surah;
      }
    });
    var counts = {};
    if (raw.counts && typeof raw.counts === "object") {
      Object.keys(raw.counts).forEach(function (day) {
        if (!raw.counts[day] || typeof raw.counts[day] !== "object") return;
        var clean = {};
        Object.keys(raw.counts[day]).forEach(function (key) {
          var n = Math.floor(Number(raw.counts[day][key]));
          if (n > 0) clean[key] = n;
        });
        if (Object.keys(clean).length) counts[day] = clean;
      });
    }
    var bookmark = {};
    if (raw.bookmark && typeof raw.bookmark === "object") {
      Object.keys(raw.bookmark).forEach(function (key) {
        var n = Math.floor(Number(raw.bookmark[key]));
        if (n > 0) bookmark[key] = n;
      });
    }
    var scale = Number(raw.fontScale);
    if (!isFinite(scale)) scale = 1.2;
    scale = Math.min(1.75, Math.max(1, scale));
    var offset = Number(raw.hijriOffset);
    if (!isFinite(offset)) offset = -1;
    offset = Math.max(-2, Math.min(2, Math.round(offset)));
    return {
      name: String(raw.name || "").slice(0, 40),
      reminderTime: /^\d{2}:\d{2}$/.test(raw.reminderTime) ? raw.reminderTime : "08:00",
      remindersOn: !!raw.remindersOn,
      lastNotified: raw.lastNotified || "",
      fontScale: scale,
      showTranslation: raw.showTranslation !== false,
      dark: !!raw.dark,
      ashuraShort: !!raw.ashuraShort,
      welcomed: !!raw.welcomed,
      hijriOffset: offset,
      counts: counts,
      adhkarPrefs: raw.adhkarPrefs && typeof raw.adhkarPrefs === "object" ? raw.adhkarPrefs : {},
      bookmark: bookmark,
      items: orderItems(items)
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) {
        var old = localStorage.getItem("chehel-rooz-v1");
        if (old) {
          var migrated = normalize(JSON.parse(old));
          migrated.welcomed = false;
          return migrated;
        }
        return fresh();
      }
      return normalize(JSON.parse(raw));
    } catch (e) {
      return fresh();
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      storageOk = true;
    } catch (e) {
      storageOk = false;
    }
  }

  function applyTheme() {
    document.documentElement.classList.toggle("dark", !!state.dark);
    document.documentElement.style.setProperty("--read-scale", String(state.fontScale || 1.2));
  }

  function perfect(date) {
    var due = itemsFor(date);
    return due.length > 0 && due.every(function (item) { return item.done[date]; });
  }

  function dailyDoneCount(date) {
    return itemsFor(date).filter(function (item) { return item.done[date]; }).length;
  }

  function greeting() {
    var hour = new Date().getHours();
    var text = hour < 11 ? "صبح بخیر" : hour < 15 ? "روز بخیر" : hour < 19 ? "عصر بخیر" : "شب بخیر";
    if (state.name.trim()) text += "، " + state.name.trim();
    return text;
  }

  function accentClass(item) {
    if (item.id === "ashura") return "accent-maroon";
    if (item.kind === "weekday") return "accent-teal";
    if (item.kind === "custom" || item.kind === "shastqaf" || item.kind === "salat") return "accent-brass";
    return "accent-green";
  }

  function isQuranLike(item) {
    return item.kind === "quran" || item.kind === "weekday";
  }

  function toast(message) {
    var node = document.getElementById("toast");
    node.textContent = message;
    node.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { node.hidden = true; }, 3200);
  }

  function ask(message, okLabel, cancelLabel) {
    return new Promise(function (resolve) {
      var modal = document.getElementById("modal");
      var ok = document.getElementById("modalOk");
      var cancel = document.getElementById("modalCancel");
      document.getElementById("modalText").textContent = message;
      ok.textContent = okLabel || "بله";
      cancel.textContent = cancelLabel || "انصراف";
      modal.hidden = false;
      function cleanup(value) {
        modal.hidden = true;
        ok.removeEventListener("click", onOk);
        cancel.removeEventListener("click", onCancel);
        modal.removeEventListener("click", onBackdrop);
        document.removeEventListener("keydown", onKey);
        resolve(value);
      }
      function onOk() { cleanup(true); }
      function onCancel() { cleanup(false); }
      function onBackdrop(e) { if (e.target === modal) cleanup(false); }
      function onKey(e) { if (e.key === "Escape") cleanup(false); }
      ok.addEventListener("click", onOk);
      cancel.addEventListener("click", onCancel);
      modal.addEventListener("click", onBackdrop);
      document.addEventListener("keydown", onKey);
      ok.focus();
    });
  }

  function toggleDate(id, date) {
    var item = state.items.filter(function (it) { return it.id === id; })[0];
    if (!item) return;
    var was = perfect(date);
    if (item.done[date]) delete item.done[date];
    else item.done[date] = true;
    save();
    if (!was && perfect(date) && date === isoLocal()) toast("خدا قبول کند.");
    rerender();
  }

  function toggleToday(id) {
    toggleDate(id, isoLocal());
  }

  function markAll(date, value) {
    itemsFor(date).forEach(function (item) {
      if (value) item.done[date] = true;
      else delete item.done[date];
    });
    save();
    if (value && date === isoLocal()) toast("خدا قبول کند.");
    rerender();
  }

  function go(hash) {
    if (location.hash === hash) renderAt(false);
    else location.hash = hash;
  }

  function parseRoute() {
    var parts = decodeURIComponent(location.hash || "#/").replace(/^#/, "").split("/").filter(Boolean);
    if (!parts.length) return { name: "home" };
    if (parts[0] === "read" && parts[1]) return { name: "read", id: parts[1] };
    if (parts[0] === "days") return { name: "days" };
    if (parts[0] === "settings") return { name: "settings" };
    if (parts[0] === "adhkar" && parts[1]) return { name: "adhkar", id: parts[1] };
    if (parts[0] === "new") return { name: "edit", id: null };
    if (parts[0] === "edit" && parts[1]) return { name: "edit", id: parts[1] };
    return { name: "home" };
  }

  function navKey(name) {
    if (name === "days") return "days";
    if (name === "settings") return "settings";
    return "home";
  }

  function topbar() {
    return el("header", { class: "topbar" }, [
      el("div", { class: "brand" }, [el("span", { class: "mark", text: "✦" }), el("span", { text: "اذکار" })]),
      el("div", { class: "today-label", text: formatHijri(isoLocal(), true) })
    ]);
  }

  function nav(name) {
    var active = navKey(name);
    function btn(hash, label, key) {
      return el("button", { type: "button", class: active === key ? "on" : "", onclick: function () { go(hash); } }, [label]);
    }
    return el("nav", { class: "nav" }, [
      btn("#/", "خانه", "home"),
      btn("#/days", "تقویم", "days"),
      btn("#/settings", "تنظیمات", "settings")
    ]);
  }

  function getAdhkarCount(dhikr, iso) {
    iso = iso || isoLocal();
    var d = resolveDhikr(dhikr);
    if (!d) return 0;
    if (d.scope === "month") {
      var bag = state.counts[monthKey(iso)] || {};
      return bag[d.id] || 0;
    }
    var dayBag = state.counts[iso] || {};
    return dayBag[d.id] || 0;
  }

  function adhkarStorageKey(dhikr, iso) {
    iso = iso || isoLocal();
    return dhikr.scope === "month" ? monthKey(iso) : iso;
  }

  function addAdhkarCount(dhikr, delta, iso) {
    iso = iso || isoLocal();
    var d = resolveDhikr(dhikr);
    if (!d || d.mode === "check") return;
    var key = adhkarStorageKey(d, iso);
    var target = dhikrTarget(d);
    var current = getAdhkarCount(d, iso);
    if (delta > 0 && current >= target) {
      toast("شمارش این ذکر تمام شده است.");
      return;
    }
    var next = Math.max(0, Math.min(target, current + delta));
    if (!state.counts[key]) state.counts[key] = {};
    if (next === 0) delete state.counts[key][d.id];
    else state.counts[key][d.id] = next;
    if (!Object.keys(state.counts[key]).length) delete state.counts[key];
    save();
    if (navigator.vibrate) navigator.vibrate(10);
    if (delta > 0 && next === target) toast("تمام شد. خدا قبول کند.");
    focusId = "adhkar-" + d.id;
    rerender();
  }

  function toggleAdhkarCheck(dhikr, iso) {
    iso = iso || isoLocal();
    var d = resolveDhikr(dhikr);
    if (!d) return;
    var key = adhkarStorageKey(d, iso);
    var current = getAdhkarCount(d, iso);
    if (!state.counts[key]) state.counts[key] = {};
    if (current > 0) delete state.counts[key][d.id];
    else state.counts[key][d.id] = 1;
    if (!Object.keys(state.counts[key]).length) delete state.counts[key];
    save();
    if (navigator.vibrate) navigator.vibrate(10);
    if (current === 0) toast("خدا قبول کند.");
    focusId = "adhkar-" + d.id;
    rerender();
  }

  function viewHome() {
    var today = isoLocal();
    var h = hijriOf(today);
    var pack = monthAdhkar(today);
    var monthDates = currentMonthDates();
    var doneDays = monthDates.filter(perfect).length;
    var pct = monthDates.length ? (doneDays / monthDates.length) * 100 : 0;
    var pending = itemsFor(today).filter(function (item) { return !item.done[today]; });

    return el("section", {}, [
      el("div", { class: "hero" }, [
        el("p", { class: "hero-kicker", text: greeting() }),
        el("h1", { class: "hero-day", text: faNum(h.hd) + " " + HIJRI_MONTHS[h.hm - 1] }),
        el("p", { class: "hero-sub", text: WEEKDAYS[parseISO(today).getDay()] + " · سال " + faNum(h.hy) }),
        el("div", { class: "date-pair" }, [
          el("span", { class: "date-pill", text: "قمری: " + formatHijri(today, false) }),
          el("span", { class: "date-pill", text: "شمسی: " + formatJalali(today, false) })
        ]),
        el("div", { class: "bar", style: "margin-top:14px" }, [el("span", { style: "width:" + pct + "%" })]),
        el("p", { class: "hero-sub", text: faNum(doneDays) + " روز کامل از " + faNum(monthDates.length) + " روز این ماه" }),
        pending.length === 0 ? el("p", { class: "ok-line", text: "برنامهٔ امروز تمام شد. خدا قبول کند." }) : null
      ]),
      !storageOk ? el("p", { class: "hint-btn", text: "این مرورگر تیک‌ها را نگه نمی‌دارد. برنامه را با Chrome یا Edge باز کنید." }) : null,
      !state.welcomed ? el("div", { class: "welcome" }, [
        el("p", { text: "اینجا تقویم قمری و شمسی می‌بینید. زیارت عاشورا، دعای شصت قاف و سورهٔ هر روز هفته مانده‌اند. نمازهای نوبتی، نماز استخاره، نماز والدین، نماز حاجت پنجشنبه و اعمال روز جمعه هم اضافه شده‌اند. اعمال ماه رجب هم با شمارنده و تیک هست." }),
        el("button", { type: "button", class: "primary wide", text: "باشه، شروع کنیم", onclick: function () { state.welcomed = true; save(); rerender(); } })
      ]) : null,
      el("div", {}, itemsFor(today).map(itemCard)),
      istikharaCard(),
      occasionalHint(today),
      fridayHomeBlock(today),
      pack ? adhkarHomeBlock(pack, today) : el("div", { class: "block" }, [
        el("h2", { text: "اذکار این ماه" }),
        el("p", { class: "muted", text: "الان ماه " + HIJRI_MONTHS[h.hm - 1] + " است. اذکار ویژهٔ رجب وقتی ماه رجب باشد اینجا می‌آید." })
      ]),
      el("div", { class: "block" }, [
        el("h2", { text: "سوره‌های هفته" }),
        el("div", { class: "schedule" }, [6, 0, 1, 2, 3, 4, 5].map(function (d) {
          var info = WEEKDAY_SURAHS[d];
          return el("div", { class: "schedule-row" }, [
            el("span", { text: WEEKDAYS[d] }),
            el("span", { text: info.name })
          ]);
        }))
      ]),
      el("button", { type: "button", class: "ghost wide", text: "اگر چیز دیگری هم می‌خوانید، اضافه کنید", onclick: function () { go("#/new"); } })
    ]);
  }

  function adhkarHomeBlock(pack, today) {
    return el("div", { class: "block" }, [
      el("h2", { text: "اعمال ماه " + pack.name }),
      el("p", { class: "muted", text: pack.note }),
      pack.tableLink ? el("button", {
        type: "button",
        class: "ghost wide",
        text: "جدول مراقبه برای چاپ",
        onclick: function () { openExternal(pack.tableLink); }
      }) : null,
      el("div", {}, pack.items.map(function (raw) {
        var dhikr = resolveDhikr(raw);
        var count = getAdhkarCount(dhikr, today);
        var target = dhikrTarget(dhikr);
        var done = count >= target;
        var suggest = todaySuggest(dhikr, today);
        var status = dhikr.mode === "check"
          ? (done ? "امروز انجام شد" : "برای امروز مانده")
          : (dhikr.scope === "month" ? "در طول ماه" : "هر روز");
        if (suggest != null) status += " · پیشنهاد امروز " + faNum(suggest);
        return el("article", { class: "card accent-brass" }, [
          el("div", { class: "card-head" }, [
            el("h3", { class: "card-title", text: dhikr.title }),
            el("span", { class: "card-count", text: dhikr.mode === "check" ? (done ? "✓" : "—") : (faNum(count) + " / " + faNum(target)) })
          ]),
          el("p", { class: "status", text: status }),
          el("p", { class: "small", text: dhikr.hint }),
          dhikr.variants ? el("div", { class: "actions" }, Object.keys(dhikr.variants).map(function (key) {
            var v = dhikr.variants[key];
            return el("button", {
              type: "button",
              class: dhikr.variantKey === key ? "on" : "ghost",
              text: v.label,
              onclick: function () { setAdhkarVariant(dhikr.id, key); }
            });
          })) : null,
          el("div", { class: "actions" }, [
            dhikr.mode === "check"
              ? el("button", {
                type: "button",
                class: done ? "done" : "primary",
                id: "adhkar-" + dhikr.id,
                onclick: function () { toggleAdhkarCheck(dhikr, today); }
              }, [done ? "انجام شد" : "انجام دادم"])
              : el("button", {
                type: "button",
                class: done ? "done" : "primary",
                id: "adhkar-" + dhikr.id,
                onclick: function () { addAdhkarCount(dhikr, 1, today); }
              }, [done ? "تمام شد" : "یکی شمردم"]),
            el("button", { type: "button", class: "ghost", text: (dhikr.arabic || dhikr.source === "tehlil") ? "متن" : "جزئیات", onclick: function () { go("#/adhkar/" + dhikr.id); } }),
            dhikr.link ? el("button", {
              type: "button",
              class: "ghost",
              text: dhikr.linkLabel || "لینک",
              onclick: function () { openExternal(dhikr.link); }
            }) : null
          ])
        ]);
      }))
    ]);
  }

  function istikharaCard() {
    return el("article", { class: "card accent-brass" }, [
      el("div", { class: "card-head" }, [
        el("h2", { class: "card-title", text: "نماز استخاره" })
      ]),
      el("p", { class: "status", text: "هر وقت برای کاری خواستید" }),
      el("p", { class: "small", text: "دو رکعت: رکعت اول حمد و الرحمن، رکعت دوم حمد و حشر." }),
      el("div", { class: "actions" }, [
        el("button", { type: "button", class: "primary", text: "خواندن", onclick: function () { go("#/read/istikhara"); } })
      ])
    ]);
  }

  function occasionalHint(today) {
    var weekday = parseISO(today).getDay();
    var h = hijriOf(today);
    var notes = [];
    if (!(h.hm === 11 && weekday === 0)) notes.push("غسل و نماز یکشنبهٔ ذی‌القعده فقط در یکشنبه‌های ماه ذی‌القعده می‌آید.");
    if (weekday !== 3) notes.push("نماز هدیه به امام جواد (ع) روز چهارشنبه می‌آید.");
    if (weekday !== 4) notes.push("نماز والدین و نماز حاجت پنجشنبه روز پنجشنبه می‌آیند.");
    if (weekday !== 5) notes.push("نماز جعفر طیار، نماز بین ظهر و عصر جمعه و بقیهٔ اعمال جمعه روز جمعه می‌آیند.");
    return el("div", { class: "block" }, [
      el("h2", { text: "نمازهای نوبتی" }),
      notes.length ? el("p", { class: "muted", text: notes.join(" ") }) : null,
      el("div", { class: "actions" }, [
        el("button", { type: "button", class: "ghost", text: "متن نماز یکشنبهٔ ذی‌القعده", onclick: function () { go("#/read/ziqadah-sunday"); } }),
        el("button", { type: "button", class: "ghost", text: "متن نماز هدیه به امام جواد", onclick: function () { go("#/read/jawad-wednesday"); } }),
        el("button", { type: "button", class: "ghost", text: "متن نماز والدین", onclick: function () { go("#/read/parents-thursday"); } }),
        el("button", { type: "button", class: "ghost", text: "متن نماز حاجت پنجشنبه", onclick: function () { go("#/read/bahjat-thursday"); } }),
        el("button", { type: "button", class: "ghost", text: "متن نماز جعفر طیار", onclick: function () { go("#/read/jafar-friday"); } }),
        el("button", { type: "button", class: "ghost", text: "متن نماز جمعه", onclick: function () { go("#/read/friday-between"); } })
      ])
    ]);
  }

  function fridayHomeBlock(today) {
    var pack = fridayPack();
    if (!pack) return null;
    var friday = parseISO(today).getDay() === 5;
    return el("div", { class: "block" }, [
      el("h2", { text: "اعمال مخصوص روز جمعه" }),
      el("p", { class: "muted", text: friday ? pack.note : "این اعمال مال روز جمعه است. امروز می‌توانید متن را بخوانید؛ تیک و شمارنده روز جمعه می‌آید." }),
      el("div", {}, pack.items.map(function (raw) {
        if (raw.mode === "link") {
          return el("article", { class: "card accent-brass" }, [
            el("div", { class: "card-head" }, [
              el("h3", { class: "card-title", text: raw.title })
            ]),
            el("p", { class: "small", text: raw.hint }),
            el("div", { class: "actions" }, [
              el("button", { type: "button", class: "ghost", text: "خواندن", onclick: function () { go(raw.href); } })
            ])
          ]);
        }
        var dhikr = resolveDhikr(raw);
        var count = getAdhkarCount(dhikr, today);
        var target = dhikrTarget(dhikr);
        var done = friday && count >= target;
        var status = !friday
          ? "روز جمعه"
          : (dhikr.mode === "check" ? (done ? "امروز انجام شد" : "برای امروز مانده") : (faNum(count) + " از " + faNum(target)));
        return el("article", { class: "card accent-brass" }, [
          el("div", { class: "card-head" }, [
            el("h3", { class: "card-title", text: dhikr.title }),
            el("span", { class: "card-count", text: !friday ? "—" : (dhikr.mode === "check" ? (done ? "✓" : "—") : (faNum(count) + " / " + faNum(target))) })
          ]),
          el("p", { class: "status", text: status }),
          el("p", { class: "small", text: dhikr.hint }),
          el("div", { class: "actions" }, [
            friday && dhikr.mode === "check"
              ? el("button", {
                type: "button",
                class: done ? "done" : "primary",
                id: "adhkar-" + dhikr.id,
                onclick: function () { toggleAdhkarCheck(dhikr, today); }
              }, [done ? "انجام شد" : "انجام دادم"])
              : null,
            friday && dhikr.mode !== "check"
              ? el("button", {
                type: "button",
                class: done ? "done" : "primary",
                id: "adhkar-" + dhikr.id,
                onclick: function () { addAdhkarCount(dhikr, 1, today); }
              }, [done ? "تمام شد" : "یکی شمردم"])
              : null,
            el("button", { type: "button", class: "ghost", text: "متن", onclick: function () { go("#/adhkar/" + dhikr.id); } })
          ])
        ]);
      }))
    ]);
  }

  function itemCard(item) {
    var today = isoLocal();
    var on = !!item.done[today];
    var status = on ? "امروز خوانده شد" : "برای امروز مانده";
    if (item.kind === "weekday") status = (on ? "امروز خوانده شد · " : "امروز: ") + weekdayInfo(today).name;
    if (item.id === "ziqadah-sunday") status = on ? "امروز انجام شد" : "امروز یکشنبهٔ ذی‌القعده است";
    if (item.id === "jawad-wednesday") status = on ? "امروز خوانده شد" : "امروز چهارشنبه است";
    if (item.id === "parents-thursday") status = on ? "امروز خوانده شد" : "امشب شب جمعه است";
    if (item.id === "bahjat-thursday") status = on ? "امروز خوانده شد" : "امروز پنجشنبه است";
    if (item.id === "jafar-friday" || item.id === "friday-between") status = on ? "امروز خوانده شد" : "امروز جمعه است";
    return el("article", { class: "card " + accentClass(item) }, [
      el("div", { class: "card-head" }, [
        el("h2", { class: "card-title", text: itemTitle(item, today) }),
        el("span", { class: "card-count", text: on ? "✓" : "—" })
      ]),
      el("p", { class: "status", text: status }),
      el("div", { class: "actions" }, [
        el("button", {
          type: "button",
          class: on ? "done" : "primary",
          onclick: function () { toggleToday(item.id); }
        }, [on ? "خوانده شد" : "امروز خواندم"]),
        el("button", { type: "button", class: "ghost", text: "خواندن", onclick: function () { go("#/read/" + item.id); } })
      ])
    ]);
  }

  function todayButton(item) {
    var today = isoLocal();
    if (!itemApplies(item, today)) return null;
    var on = !!item.done[today];
    return el("button", {
      type: "button",
      class: on ? "done" : "primary",
      onclick: function () { toggleToday(item.id); }
    }, [on ? "امروز خوانده شد" : "امروز خواندم"]);
  }

  function viewRead(id) {
    var item = state.items.filter(function (it) { return it.id === id; })[0];
    if (!item) {
      return el("section", {}, [
        el("h1", { class: "page-title", text: "این مورد پیدا نشد" }),
        el("button", { type: "button", class: "primary", text: "برگشت به خانه", onclick: function () { go("#/"); } })
      ]);
    }
    var body;
    if (isQuranLike(item)) body = quranView(item);
    else if (item.kind === "ashura") body = ashuraView();
    else if (item.kind === "shastqaf") body = shastqafView();
    else if (item.kind === "salat") body = salatView(item);
    else body = customView(item);
    var today = isoLocal();
    return el("section", {}, [
      el("div", { class: "toolbar" }, [
        todayButton(item),
        el("button", { type: "button", class: "ghost", text: "برگشت", onclick: function () { go("#/"); } }),
        el("button", { type: "button", class: "ghost", text: "بزرگ‌تر", onclick: function () { stepFont(1); } }),
        el("button", { type: "button", class: "ghost", text: "کوچک‌تر", onclick: function () { stepFont(-1); } }),
        isQuranLike(item) ? el("button", {
          type: "button",
          class: "ghost",
          text: state.showTranslation ? "پنهان کردن ترجمه" : "نمایش ترجمه",
          onclick: function () { state.showTranslation = !state.showTranslation; save(); rerender(); }
        }) : null,
        isQuranLike(item) ? el("button", {
          type: "button",
          id: "playBtn",
          class: "primary",
          text: player.playing && player.itemId === item.id ? "توقف صوت" : "پخش صوت",
          onclick: function () { onPlayClick(item); }
        }) : null,
        el("button", {
          type: "button",
          class: "ghost",
          text: state.dark ? "روز" : "شب",
          onclick: function () { state.dark = !state.dark; save(); applyTheme(); rerender(); }
        })
      ]),
      el("h1", { class: "page-title", text: itemTitle(item, today) }),
      item.kind === "weekday" ? el("p", { class: "muted", text: "شنبه فتح · یکشنبه یس · دوشنبه واقعه · سه‌شنبه الرحمن · چهارشنبه جن · پنجشنبه ملک · جمعه سجده" }) : null,
      item.id === "istikhara" ? el("p", { class: "muted", text: "این نماز مال روز خاصی نیست؛ هر وقت لازم شد بخوانید." }) : null,
      item.kind === "salat" && item.id !== "istikhara" && !itemApplies(item, today) ? el("p", { class: "muted", text: "امروز نوبت این نماز نیست؛ متن را می‌توانید از همین‌جا بخوانید." }) : null,
      body
    ]);
  }

  function tehlilReader(dhikr) {
    var data = window.TEHLIL;
    if (!data || !data.sections || !data.sections.length) {
      return el("div", { class: "card" }, [
        el("p", { class: "muted", text: "متن آیات تهلیل پیدا نشد. از PDF استفاده کنید." })
      ]);
    }
    return el("div", { class: "tehlil-list" }, data.sections.map(function (section) {
      return el("article", { class: "card" }, [
        el("p", { class: "small", text: faNum(section.n) + " · " + section.label }),
        el("p", { class: "script", text: section.ar })
      ]);
    }));
  }

  function viewAdhkar(id) {
    var today = isoLocal();
    var raw = findDhikr(id, today);
    var dhikr = resolveDhikr(raw);
    if (!dhikr) {
      return el("section", {}, [
        el("h1", { class: "page-title", text: "این ذکر پیدا نشد" }),
        el("button", { type: "button", class: "primary", text: "برگشت", onclick: function () { go("#/"); } })
      ]);
    }
    var count = getAdhkarCount(dhikr, today);
    var target = dhikrTarget(dhikr);
    var done = count >= target;
    var suggest = todaySuggest(dhikr, today);
    var steps = [1, 10, 35, 100].filter(function (n) { return n === 1 || target >= n * 2; });
    var fridayItem = !!(fridayPack() && fridayPack().items.some(function (item) { return item.id === id; }));
    var canTrack = !fridayItem || parseISO(today).getDay() === 5;
    return el("section", {}, [
      el("div", { class: "toolbar" }, [
        el("button", { type: "button", class: "ghost", text: "برگشت", onclick: function () { go("#/"); } }),
        el("button", { type: "button", class: "ghost", text: "بزرگ‌تر", onclick: function () { stepFont(1); } }),
        el("button", { type: "button", class: "ghost", text: "کوچک‌تر", onclick: function () { stepFont(-1); } })
      ]),
      el("h1", { class: "page-title", text: dhikr.title }),
      el("p", { class: "muted", text: dhikr.hint }),
      fridayItem && !canTrack ? el("p", { class: "muted", text: "تیک و شمارندهٔ این عمل مال روز جمعه است. امروز می‌توانید متن را بخوانید." }) : null,
      suggest != null ? el("p", { class: "ok-line", text: "پیشنهاد امروز: " + faNum(suggest) + " مرتبه" }) : null,
      dhikr.variants ? el("div", { class: "actions", style: "margin-bottom:12px" }, Object.keys(dhikr.variants).map(function (key) {
        var v = dhikr.variants[key];
        return el("button", {
          type: "button",
          class: dhikr.variantKey === key ? "on" : "ghost",
          text: v.label,
          onclick: function () { setAdhkarVariant(dhikr.id, key); }
        });
      })) : null,
      dhikr.steps ? el("div", { class: "block" }, [
        el("h2", { text: "روش انجام" }),
        el("ol", { class: "salat-steps" }, dhikr.steps.map(function (step) {
          return el("li", { text: step });
        }))
      ]) : null,
      dhikr.surah ? quranSurahBlock(dhikr.title, dhikr.surah) : null,
      dhikr.source === "tehlil" ? tehlilReader(dhikr) : (
        dhikr.arabic && !dhikr.surah ? el("div", { class: "card" }, [
          el("p", { class: "script", text: dhikr.arabic }),
          dhikr.fa ? el("p", { class: "small", text: dhikr.fa }) : null,
          dhikr.after ? el("div", { class: "short-phrase" }, [
            el("p", { class: "small", text: "بعد از تمام شدن، دست‌ها را بالا ببرید و بگویید:" }),
            el("p", { class: "script", text: dhikr.after })
          ]) : null
        ]) : (dhikr.arabic || dhikr.surah ? null : el("div", { class: "card" }, [
          el("p", { class: "muted", text: "متن کامل یا صوت را از لینک زیر ببینید." })
        ]))
      ),
      dhikr.pdf ? el("button", {
        type: "button",
        class: "ghost wide",
        text: "باز کردن PDF",
        onclick: function () { openExternal(dhikr.pdf); }
      }) : null,
      dhikr.link ? el("button", {
        type: "button",
        class: "ghost wide",
        text: dhikr.linkLabel || "باز کردن لینک",
        onclick: function () { openExternal(dhikr.link); }
      }) : null,
      !canTrack || dhikr.mode === "link" ? null : dhikr.mode === "check"
        ? el("div", { class: "counter-card" + (done ? " full" : "") }, [
          el("p", { class: "center", text: done ? "امروز انجام شد" : "هنوز برای امروز تیک نخورده" }),
          el("button", {
            type: "button",
            id: "adhkar-" + dhikr.id,
            class: done ? "done wide" : "primary wide",
            text: done ? "انجام شد · برداشتن تیک" : "انجام دادم",
            onclick: function () { toggleAdhkarCheck(dhikr, today); }
          })
        ])
        : el("div", { class: "counter-card" + (done ? " full" : "") }, [
          el("div", { class: "counter-num", text: faNum(count) }),
          el("p", { class: "center", text: "از " + faNum(target) + " · مانده " + faNum(Math.max(0, target - count)) }),
          el("button", {
            type: "button",
            id: "adhkar-" + dhikr.id,
            class: "primary wide",
            text: done ? "تمام شد" : "یکی شمردم",
            onclick: function () { addAdhkarCount(dhikr, 1, today); }
          }),
          el("div", { class: "actions" }, steps.map(function (n) {
            return el("button", {
              type: "button",
              class: "ghost",
              text: "+" + faNum(n),
              onclick: function () { addAdhkarCount(dhikr, n, today); }
            });
          })),
          el("div", { class: "actions" }, [
            el("button", { type: "button", class: "ghost", text: "یکی کم کن", onclick: function () { addAdhkarCount(dhikr, -1, today); } }),
            el("button", { type: "button", class: "ghost", text: "از نو", onclick: async function () {
              var ok = await ask("شمارنده صفر شود؟");
              if (!ok) return;
              var key = adhkarStorageKey(dhikr, today);
              if (state.counts[key]) {
                delete state.counts[key][dhikr.id];
                if (!Object.keys(state.counts[key]).length) delete state.counts[key];
              }
              save();
              rerender();
            } })
          ])
        ])
    ]);
  }

  function quranView(item) {
    var surah = itemSurah(item);
    var data = window.QURAN && window.QURAN[surah];
    if (!data) return el("p", { text: "متن این سوره پیدا نشد." });
    var key = bookmarkKey(item);
    var bookmark = state.bookmark[key] || 0;
    return el("div", {}, [
      el("p", { class: "muted center", text: data.arabicName + " · " + faNum(data.ayahs.length) + " آیه" }),
      el("p", { class: "small center", id: "trStatus", text: state.showTranslation ? "ترجمه با اولین اتصال اینترنت می‌ماند روی همین دستگاه." : "" }),
      bookmark > 0 ? el("button", {
        type: "button",
        class: "ghost",
        text: "ادامه از آیه " + faNum(data.ayahs[bookmark].n),
        onclick: function () {
          var node = document.querySelector('.ayah[data-i="' + bookmark + '"]');
          if (node) node.scrollIntoView({ block: "center", behavior: "smooth" });
        }
      }) : null,
      el("div", {}, data.ayahs.map(function (ayah, index) {
        return el("button", {
          type: "button",
          class: "ayah",
          "data-i": String(index),
          onclick: function () { playFrom(item, index); }
        }, [
          el("span", { class: "ayah-num", text: faNum(ayah.n) }),
          el("p", { class: "script", text: ayah.ar }),
          state.showTranslation ? el("p", { class: "tr", "data-tr": String(ayah.n), text: "…" }) : null
        ]);
      })),
      el("p", { class: "small center", text: "صوت: مشاری بن راشد العفاسی. با زدن هر آیه، از همان‌جا شروع می‌شود." })
    ]);
  }

  function shastqafView() {
    var data = window.SHASTQAF;
    if (!data) return el("p", { text: "متن دعای شصت قاف پیدا نشد." });
    return el("div", {}, [
      el("p", { class: "muted", text: data.note }),
      el("div", {}, data.sections.map(function (section) {
        return el("section", { class: "card section" }, [
          el("h2", { text: section.label }),
          el("p", { class: "script", text: section.ar })
        ]);
      }))
    ]);
  }

  function ashuraView() {
    var chips = [
      ["salam", "سلام"], ["mosibat", "مصیبت"], ["laan", "صد لعن"], ["salam100", "صد سلام"], ["sajdah", "سجده"]
    ];
    return el("div", {}, [
      el("div", { class: "chips" }, chips.map(function (chip) {
        return el("button", {
          type: "button",
          class: "chip",
          onclick: function () {
            var node = document.getElementById("sec-" + chip[0]);
            if (node) node.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        }, [chip[1]]);
      })),
      el("div", { class: "segment" }, [
        el("button", { type: "button", class: state.ashuraShort ? "" : "on", onclick: function () { setShort(false); } }, ["صد بار کامل"]),
        el("button", { type: "button", class: state.ashuraShort ? "on" : "", onclick: function () { setShort(true); } }, ["یک بار و نود و نه بار کوتاه"])
      ]),
      el("p", { class: "small", text: state.ashuraShort
        ? "یک بار متن کامل را بخوانید و نود و نه بار جملهٔ کوتاه را بگویید."
        : "هر بخش را به ترتیب بخوانید. روی لعن و سلام، هر بار دکمهٔ شمارنده را بزنید."
      }),
      el("div", {}, window.ASHURA.sections.map(renderSection)),
      el("p", { class: "small", text: window.ASHURA.note })
    ]);
  }

  function renderSection(section) {
    var kids = [
      el("h2", { text: section.title }),
      el("p", { class: "muted", text: section.hint })
    ];
    if (section.counter) kids.push(counterBlock(section));
    else kids.push(el("p", { class: "script", text: section.arabic }));
    return el("section", { class: "card section" + (section.sajdah ? " sajdah" : ""), id: "sec-" + section.id }, kids);
  }

  function counterStorageKey(which) {
    return state.ashuraShort ? which + "Short" : which;
  }

  function counterMax() {
    return state.ashuraShort ? 99 : 100;
  }

  function getCount(which) {
    var bag = state.counts[isoLocal()] || {};
    return bag[counterStorageKey(which)] || 0;
  }

  function addCount(which, delta) {
    var max = counterMax();
    var current = getCount(which);
    if (delta > 0 && current >= max) {
      toast("شمارش این بخش تمام شده است.");
      return;
    }
    var next = Math.max(0, Math.min(max, current + delta));
    var day = isoLocal();
    var key = counterStorageKey(which);
    if (!state.counts[day]) state.counts[day] = {};
    if (next === 0) delete state.counts[day][key];
    else state.counts[day][key] = next;
    if (!Object.keys(state.counts[day]).length) delete state.counts[day];
    save();
    if (navigator.vibrate) navigator.vibrate(10);
    if (delta > 0 && next === max) toast(max === 100 ? "صد بار تمام شد." : "نود و نه بار تمام شد.");
    focusId = "plus-" + which;
    rerender();
  }

  async function resetCount(which) {
    var ok = await ask("شمارنده صفر شود؟");
    if (!ok) return;
    var day = isoLocal();
    var key = counterStorageKey(which);
    if (state.counts[day]) {
      delete state.counts[day][key];
      if (!Object.keys(state.counts[day]).length) delete state.counts[day];
    }
    save();
    rerender();
  }

  function counterBlock(section) {
    var count = getCount(section.counter);
    var max = counterMax();
    var done = count >= max;
    return el("div", {}, [
      el("p", { class: "script", text: section.arabic }),
      state.ashuraShort ? el("div", { class: "short-phrase" }, [
        el("p", { class: "small", text: "بعد از یک بار خواندن متن بالا، این جمله را نود و نه بار بگویید:" }),
        el("p", { class: "script", text: section.short })
      ]) : el("p", { class: "small center", text: "هر بار که متن بالا را خواندید، دکمه را بزنید." }),
      el("div", { class: "counter-card" + (done ? " full" : "") }, [
        el("div", { class: "counter-num", text: faNum(count) }),
        el("p", { class: "center", text: "از " + faNum(max) + " · مانده " + faNum(max - count) }),
        el("button", {
          type: "button",
          id: "plus-" + section.counter,
          class: "primary wide",
          text: done ? "تمام شد" : "یکی شمردم",
          onclick: function () { addCount(section.counter, 1); }
        }),
        el("div", { class: "actions" }, [
          el("button", { type: "button", class: "ghost", text: "یکی کم کن", onclick: function () { addCount(section.counter, -1); } }),
          el("button", { type: "button", class: "ghost", text: "از نو", onclick: function () { resetCount(section.counter); } })
        ])
      ])
    ]);
  }

  function setShort(value) {
    state.ashuraShort = value;
    save();
    rerender();
  }

  function getSalatCount(id, iso) {
    iso = iso || isoLocal();
    var bag = state.counts[iso] || {};
    return bag[id] || 0;
  }

  function addSalatCount(id, delta, target, iso) {
    iso = iso || isoLocal();
    var current = getSalatCount(id, iso);
    if (delta > 0 && current >= target) {
      toast("شمارش تمام شده است.");
      return;
    }
    var next = Math.max(0, Math.min(target, current + delta));
    if (!state.counts[iso]) state.counts[iso] = {};
    if (next === 0) delete state.counts[iso][id];
    else state.counts[iso][id] = next;
    if (!Object.keys(state.counts[iso]).length) delete state.counts[iso];
    save();
    if (navigator.vibrate) navigator.vibrate(10);
    if (delta > 0 && next === target) toast("تمام شد. خدا قبول کند.");
    focusId = "salat-" + id;
    rerender();
  }

  function surahBlock(title, lines) {
    return el("div", { class: "card" }, [
      el("h3", { class: "card-title", text: title }),
      el("p", { class: "script", text: (lines || []).join("\n") })
    ]);
  }

  function quranSurahBlock(title, surah) {
    var data = window.QURAN && window.QURAN[String(surah)];
    if (!data) return el("p", { text: "متن " + title + " پیدا نشد." });
    return el("div", { class: "block" }, [
      el("h3", { class: "card-title", text: title }),
      el("p", { class: "muted center", text: data.arabicName + " · " + faNum(data.ayahs.length) + " آیه" })
    ].concat(data.ayahs.map(function (ayah) {
      return el("div", { class: "ayah" }, [
        el("span", { class: "ayah-num", text: faNum(ayah.n) }),
        el("p", { class: "script", text: ayah.ar })
      ]);
    })));
  }

  function salatCounter(id, title, target) {
    var count = getSalatCount(id);
    var done = count >= target;
    return el("div", { class: "counter-card" + (done ? " full" : "") }, [
      el("p", { class: "center", text: title }),
      el("div", { class: "counter-num", text: faNum(count) }),
      el("p", { class: "center", text: "از " + faNum(target) + " · مانده " + faNum(Math.max(0, target - count)) }),
      el("button", {
        type: "button",
        id: "salat-" + id,
        class: "primary wide",
        text: done ? "تمام شد" : "یکی شمردم",
        onclick: function () { addSalatCount(id, 1, target); }
      }),
      el("div", { class: "actions" }, [
        el("button", { type: "button", class: "ghost", text: "+۱۰", onclick: function () { addSalatCount(id, 10, target); } }),
        el("button", { type: "button", class: "ghost", text: "یکی کم کن", onclick: function () { addSalatCount(id, -1, target); } }),
        el("button", { type: "button", class: "ghost", text: "از نو", onclick: async function () {
          var ok = await ask("شمارنده صفر شود؟");
          if (!ok) return;
          var iso = isoLocal();
          if (state.counts[iso]) {
            delete state.counts[iso][id];
            if (!Object.keys(state.counts[iso]).length) delete state.counts[iso];
          }
          save();
          rerender();
        } })
      ])
    ]);
  }

  function salatView(item) {
    var pack = salatPack(item);
    var data = window.SALAT;
    if (!pack || !data) return el("p", { text: "متن این نماز پیدا نشد." });
    var kids = [
      el("p", { class: "muted", text: pack.when }),
      el("p", { class: "small", text: pack.note }),
      el("div", { class: "block" }, [
        el("h2", { text: "روش انجام" }),
        el("ol", { class: "salat-steps" }, pack.steps.map(function (step) {
          return el("li", { text: step });
        }))
      ]),
      surahBlock("سورهٔ حمد", data.hamd)
    ];
    if (item.id === "istikhara") {
      kids.push(quranSurahBlock("رکعت اول · سورهٔ الرحمن", 55));
      kids.push(surahBlock("رکعت دوم · سورهٔ حمد", data.hamd));
      kids.push(quranSurahBlock("رکعت دوم · سورهٔ حشر", 59));
      kids.push(el("div", { class: "card" }, [
        el("p", { class: "small", text: "بعد از سلام · ۱۰۱ مرتبه" }),
        el("p", { class: "script", text: pack.dhikr }),
        el("p", { class: "small", text: pack.dhikrFa })
      ]));
      kids.push(salatCounter("istikhara-dhikr", "ذکر استخاره", pack.dhikrTarget));
      kids.push(el("div", { class: "card" }, [
        el("p", { class: "small", text: "دعای استخاره" }),
        el("p", { class: "script", text: pack.dua }),
        el("p", { class: "small", text: pack.duaFa })
      ]));
      return el("div", {}, kids);
    }
    if (item.id === "jafar-friday") {
      kids.push(quranSurahBlock("رکعت اول · سورهٔ زلزال", 99));
      kids.push(surahBlock("رکعت دوم · سورهٔ حمد", data.hamd));
      kids.push(quranSurahBlock("رکعت دوم · سورهٔ عادیات", 100));
      kids.push(surahBlock("رکعت سوم · سورهٔ حمد", data.hamd));
      kids.push(quranSurahBlock("رکعت سوم · سورهٔ نصر", 110));
      kids.push(surahBlock("رکعت چهارم · سورهٔ حمد", data.hamd));
      kids.push(surahBlock("رکعت چهارم · سورهٔ توحید", data.tawhid));
      kids.push(el("div", { class: "card" }, [
        el("p", { class: "small", text: "تسبیحات نماز جعفر" }),
        el("p", { class: "script", text: pack.tasbih }),
        el("p", { class: "small", text: pack.tasbihFa })
      ]));
      (pack.counters || []).forEach(function (counter) {
        kids.push(salatCounter(counter.id, counter.title, counter.target));
      });
      kids.push(el("div", { class: "card" }, [
        el("p", { class: "small", text: "سجدهٔ آخر رکعت چهارم" }),
        el("p", { class: "script", text: pack.dua }),
        el("p", { class: "small", text: pack.duaFa }),
        el("p", { class: "small", text: pack.duaNote })
      ]));
      return el("div", {}, kids);
    }
    if (item.id === "parents-thursday") {
      (pack.verses || []).forEach(function (verse, index) {
        if (index === 1) kids.push(surahBlock("رکعت دوم · سورهٔ حمد", data.hamd));
        kids.push(el("div", { class: "card" }, [
          el("p", { class: "small", text: verse.label }),
          el("p", { class: "script", text: verse.text }),
          el("p", { class: "small", text: verse.fa })
        ]));
        kids.push(salatCounter(verse.id, verse.label, verse.target));
      });
      return el("div", {}, kids);
    }
    kids.push(surahBlock("سورهٔ توحید", data.tawhid));
    if (item.id === "bahjat-thursday") {
      kids.push(el("div", { class: "card" }, [
        el("p", { class: "small", text: "صلوات بعد از نماز · ۵۱ مرتبه" }),
        el("p", { class: "script", text: pack.salawat })
      ]));
      kids.push(el("div", { class: "card" }, [
        el("p", { class: "small", text: "در سجده · ۱۰۰ مرتبه" }),
        el("p", { class: "script", text: pack.yaAllah })
      ]));
      (pack.counters || []).forEach(function (counter) {
        kids.push(salatCounter(counter.id, counter.title, counter.target));
      });
      return el("div", {}, kids);
    }
    if (item.id === "friday-between") {
      (pack.counters || []).forEach(function (counter) {
        kids.push(salatCounter(counter.id, counter.title, counter.target));
      });
      kids.push(el("div", { class: "card" }, [
        el("p", { class: "small", text: "دعای بعد از نماز" }),
        el("p", { class: "script", text: pack.dua }),
        el("p", { class: "small", text: pack.duaFa }),
        el("p", { class: "small", text: pack.duaNote })
      ]));
      return el("div", {}, kids);
    }
    if (item.id === "ziqadah-sunday") {
      kids.push(surahBlock("سورهٔ فلق", data.falaq));
      kids.push(surahBlock("سورهٔ ناس", data.nas));
      kids.push(el("div", { class: "card" }, [
        el("p", { class: "small", text: "استغفار · هفتاد مرتبه" }),
        el("p", { class: "script", text: pack.istighfar })
      ]));
      kids.push(salatCounter("ziqadah-istighfar", "استغفار", pack.istighfarTarget));
      kids.push(el("div", { class: "card" }, [
        el("p", { class: "small", text: "بعد از استغفار، یک مرتبه:" }),
        el("p", { class: "script", text: pack.closeDhikr })
      ]));
      kids.push(el("div", { class: "card" }, [
        el("p", { class: "small", text: "دعای پایانی" }),
        el("p", { class: "script", text: pack.dua }),
        el("p", { class: "small", text: pack.duaFa })
      ]));
    } else {
      kids.push(el("div", { class: "card" }, [
        el("p", { class: "small", text: "در رکوع و سجده، سه مرتبه:" }),
        el("p", { class: "script", text: pack.salawat })
      ]));
      kids.push(el("div", { class: "card" }, [
        el("p", { class: "small", text: "بعد از سلام · ۱۴۶ مرتبه" }),
        el("p", { class: "script", text: pack.dhikr })
      ]));
      kids.push(salatCounter("jawad-gift-dhikr", "ذکر بعد از نماز", pack.dhikrTarget));
      kids.push(el("div", { class: "card" }, [
        el("p", { class: "small", text: "دعای هدیه بعد از نماز" }),
        el("p", { class: "script", text: pack.dua }),
        el("p", { class: "small", text: pack.duaFa })
      ]));
    }
    return el("div", {}, kids);
  }

  function customView(item) {
    if (!item.text) {
      return el("div", { class: "block" }, [
        el("p", { text: "برای این مورد متنی نوشته نشده." }),
        el("button", { type: "button", class: "primary", text: "نوشتن متن", onclick: function () { go("#/edit/" + item.id); } })
      ]);
    }
    return el("div", { class: "card" }, [
      el("p", { class: "custom-text", text: item.text }),
      el("button", { type: "button", class: "textbtn", text: "ویرایش متن", onclick: function () { go("#/edit/" + item.id); } })
    ]);
  }

  function chosenDate() {
    var dates = currentMonthDates();
    if (selectedDate && dates.indexOf(selectedDate) !== -1) return selectedDate;
    var today = isoLocal();
    if (dates.indexOf(today) !== -1) return today;
    return dates[0];
  }

  function viewDays() {
    var dates = currentMonthDates();
    var selected = chosenDate();
    var today = isoLocal();
    var h = hijriOf(selected);
    var firstWeekday = parseISO(dates[0]).getDay();
    var cells = [];
    for (var i = 0; i < firstWeekday; i++) cells.push(null);
    dates.forEach(function (date) { cells.push(date); });

    return el("section", {}, [
      el("h1", { class: "page-title", text: HIJRI_MONTHS[h.hm - 1] + " " + faNum(h.hy) }),
      el("p", { class: "muted", text: formatJalali(dates[0], false) + " تا " + formatJalali(dates[dates.length - 1], false) }),
      el("div", { class: "day-panel", id: "dayPanel" }, [
        el("h2", { text: formatHijri(selected, true) }),
        el("p", { class: "small", text: "شمسی: " + formatJalali(selected, false) }),
        selected > today ? el("p", { class: "small", text: "این روز هنوز نرسیده." }) : null,
        el("div", { class: "chips" }, itemsFor(selected).map(function (item) {
          var on = !!item.done[selected];
          return el("button", {
            type: "button",
            class: on ? "chip-toggle on" : "chip-toggle",
            onclick: function () { toggleDate(item.id, selected); }
          }, [on ? "✓ " + itemTitle(item, selected) : itemTitle(item, selected)]);
        })),
        el("div", { class: "actions" }, [
          el("button", { type: "button", class: "primary", text: "همه را خواندم", onclick: function () { markAll(selected, true); } }),
          el("button", { type: "button", class: "ghost", text: "پاک کردن این روز", onclick: function () { markAll(selected, false); } })
        ])
      ]),
      el("div", { class: "legend" }, [
        el("span", { class: "lg all", text: "همه" }),
        el("span", { class: "lg some", text: "بعضی" }),
        el("span", { class: "lg", text: "هنوز نه" })
      ]),
      el("div", { class: "grid" }, WEEKDAY_SHORT.map(function (w) {
        return el("div", { class: "weekday-head", text: w });
      }).concat(cells.map(function (date) {
        if (!date) return el("div", { class: "cell empty" });
        return dayCell(date, today, selected);
      })))
    ]);
  }

  function dayCell(date, today, selected) {
    var doneCount = dailyDoneCount(date);
    var total = itemsFor(date).length;
    var h = hijriOf(date);
    var cls = "cell";
    if (total && doneCount === total) cls += " all";
    else if (doneCount > 0) cls += " some";
    if (date === today) cls += " today";
    if (date === selected) cls += " selected";
    if (date > today) cls += " future";
    return el("button", {
      type: "button",
      class: cls,
      onclick: function () { selectedDate = date; rerender(); }
    }, [
      el("span", { class: "cell-num", text: faNum(h.hd) }),
      date === today ? el("span", { class: "cell-tag", text: "امروز" }) : el("span", { class: "cell-tag", text: faNum(doneCount) + "/" + faNum(total) })
    ]);
  }

  function viewSettings() {
    var h = hijriOf(isoLocal());
    return el("section", {}, [
      el("h1", { class: "page-title", text: "تنظیمات" }),
      el("div", { class: "block" }, [
        el("h2", { text: "نام" }),
        el("input", {
          type: "text",
          maxlength: "40",
          value: state.name,
          placeholder: "اگر دوست دارید",
          oninput: function (e) { state.name = e.target.value.slice(0, 40); save(); }
        })
      ]),
      el("div", { class: "block" }, [
        el("h2", { text: "تنظیم تاریخ قمری" }),
        el("p", { class: "muted", text: "الان: " + formatHijri(isoLocal(), true) }),
        el("p", { class: "small", text: "اگر تقویم یک روز جلو یا عقب بود، اینجا درستش کنید." }),
        el("div", { class: "segment" }, [-1, 0, 1].map(function (off) {
          return el("button", {
            type: "button",
            class: state.hijriOffset === off ? "on" : "",
            onclick: function () { state.hijriOffset = off; save(); rerender(); }
          }, [off === -1 ? "یک روز عقب" : off === 0 ? "پیش‌فرض" : "یک روز جلو"]);
        }))
      ]),
      el("div", { class: "block" }, [
        el("h2", { text: "یادآوری" }),
        el("label", { class: "label", text: "ساعت" }),
        el("input", {
          type: "time",
          value: state.reminderTime,
          onchange: function (e) { state.reminderTime = e.target.value || "08:00"; save(); }
        }),
        el("div", { class: "actions" }, [
          el("button", {
            type: "button",
            class: state.remindersOn ? "done" : "primary",
            text: state.remindersOn ? "یادآوری روشن است" : "روشن کردن یادآوری",
            onclick: enableReminder
          }),
          state.remindersOn ? el("button", { type: "button", class: "ghost", text: "خاموش", onclick: function () { state.remindersOn = false; save(); rerender(); } }) : null
        ])
      ]),
      el("div", { class: "block" }, [
        el("h2", { text: "ظاهر" }),
        el("div", { class: "actions" }, [
          el("button", { type: "button", class: "ghost", text: "بزرگ‌تر", onclick: function () { stepFont(1); } }),
          el("button", { type: "button", class: "ghost", text: "کوچک‌تر", onclick: function () { stepFont(-1); } }),
          el("button", {
            type: "button",
            class: state.dark ? "done" : "ghost",
            text: state.dark ? "حالت شب" : "حالت روز",
            onclick: function () { state.dark = !state.dark; save(); applyTheme(); rerender(); }
          })
        ])
      ]),
      el("div", { class: "block" }, [
        el("h2", { text: "موردها" }),
        el("div", {}, state.items.map(function (item, index) {
          return el("div", { class: "item-row" }, [
            el("span", { class: "name", text: item.title }),
            el("button", { type: "button", class: "icon-btn", text: "بالا", disabled: index === 0, onclick: function () { moveItem(item.id, -1); } }),
            el("button", { type: "button", class: "icon-btn", text: "پایین", disabled: index === state.items.length - 1, onclick: function () { moveItem(item.id, 1); } }),
            el("button", { type: "button", class: "ghost", text: "ویرایش", onclick: function () { go("#/edit/" + item.id); } })
          ]);
        })),
        el("button", { type: "button", class: "primary wide", text: "افزودن مورد جدید", onclick: function () { go("#/new"); } })
      ]),
      el("div", { class: "block" }, [
        el("h2", { text: "پشتیبان" }),
        el("div", { class: "actions" }, [
          el("button", { type: "button", class: "ghost", text: "ذخیرهٔ پشتیبان", onclick: exportBackup }),
          el("button", { type: "button", class: "ghost", text: "بازگرداندن", onclick: function () { document.getElementById("importFile").click(); } })
        ]),
        el("input", { type: "file", id: "importFile", accept: "application/json", hidden: true, onchange: onImport }),
        el("p", { class: "small", text: "ماه جاری: " + HIJRI_MONTHS[h.hm - 1] + " " + faNum(h.hy) })
      ])
    ]);
  }

  function stepFont(delta) {
    var index = 0;
    var best = 99;
    FONT_STEPS.forEach(function (step, i) {
      var dist = Math.abs(step - state.fontScale);
      if (dist < best) { best = dist; index = i; }
    });
    var next = Math.min(FONT_STEPS.length - 1, Math.max(0, index + delta));
    state.fontScale = FONT_STEPS[next];
    save();
    applyTheme();
    rerender();
  }

  function moveItem(id, dir) {
    var index = state.items.findIndex(function (item) { return item.id === id; });
    var target = index + dir;
    if (index < 0 || target < 0 || target >= state.items.length) return;
    var item = state.items.splice(index, 1)[0];
    state.items.splice(target, 0, item);
    save();
    rerender();
  }

  async function enableReminder() {
    state.remindersOn = true;
    save();
    if (!("Notification" in window)) {
      toast("این مرورگر پیام جدا نشان نمی‌دهد.");
      rerender();
      return;
    }
    try {
      var perm = await Notification.requestPermission();
      if (perm !== "granted") toast("اجازه داده نشد.");
    } catch (e) {
      toast("اجازهٔ پیام داده نشد.");
    }
    rerender();
  }

  function maybeNotify() {
    if (!state.remindersOn || !("Notification" in window) || Notification.permission !== "granted") return;
    if (!document.hidden) return;
    var now = new Date();
    var parts = (state.reminderTime || "08:00").split(":");
    var hh = Number(parts[0]);
    var mm = Number(parts[1]);
    var passed = now.getHours() > hh || (now.getHours() === hh && now.getMinutes() >= mm);
    if (!passed) return;
    var today = isoLocal(now);
    if (state.lastNotified === today) return;
    var pending = itemsFor(today).filter(function (item) { return !item.done[today]; });
    if (!pending.length) return;
    state.lastNotified = today;
    save();
    var note = new Notification("یادآوری اذکار", {
      body: formatHijri(today, false) + " · مانده: " + pending.map(function (item) { return itemTitle(item); }).join("، ")
    });
    note.onclick = function () { window.focus(); note.close(); };
  }

  function exportBackup() {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    var link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "adhkar-backup.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 1500);
    toast("پشتیبان ذخیره شد.");
  }

  function onImport(e) {
    var file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    var reader = new FileReader();
    reader.onload = async function () {
      try {
        var data = JSON.parse(String(reader.result || ""));
        if (!data || !Array.isArray(data.items)) throw new Error("bad");
        var ok = await ask("تیک‌های الان با این پرونده عوض شود؟");
        if (!ok) return;
        state = normalize(data);
        save();
        applyTheme();
        toast("بازگردانی شد.");
        renderAt(false);
      } catch (err) {
        toast("این پرونده خوانده نشد.");
      }
    };
    reader.readAsText(file);
  }

  function viewEdit(id) {
    var item = id ? state.items.filter(function (it) { return it.id === id; })[0] : null;
    if (id && !item) return el("p", { text: "این مورد پیدا نشد." });
    var isNew = !item;
    var builtin = !!(item && item.builtin);
    return el("form", { onsubmit: function (e) { e.preventDefault(); saveEdit(id); } }, [
      el("h1", { class: "page-title", text: isNew ? "افزودن" : "ویرایش" }),
      el("label", { class: "label", text: "نام" }),
      el("input", { id: "fTitle", type: "text", maxlength: "80", value: item ? item.title : "", required: true }),
      isNew ? el("div", { class: "suggest" }, SUGGESTIONS.map(function (name) {
        return el("button", { type: "button", class: "chip", onclick: function () {
          document.getElementById("fTitle").value = name;
        } }, [name]);
      })) : null,
      builtin ? el("p", { class: "muted", text: "متن این مورد داخل برنامه هست." }) : el("label", { class: "label", text: "متن" }),
      builtin ? null : el("textarea", { id: "fText", maxlength: "20000", placeholder: "اگر دوست دارید اینجا بنویسید." }, [item && item.text ? item.text : ""]),
      el("div", { class: "actions" }, [
        el("button", { type: "submit", class: "primary", text: "ذخیره" }),
        el("button", { type: "button", class: "ghost", text: "انصراف", onclick: function () { go("#/"); } })
      ]),
      !isNew && !builtin ? el("button", { type: "button", class: "danger", text: "حذف این مورد", onclick: function () { removeItem(item.id); } }) : null
    ]);
  }

  function saveEdit(id) {
    var title = document.getElementById("fTitle").value.trim();
    if (!title) { toast("نام را بنویسید."); return; }
    var textNode = document.getElementById("fText");
    var text = textNode ? textNode.value : "";
    if (!id) {
      state.items.push({
        id: "c" + Date.now(),
        title: title.slice(0, 80),
        kind: "custom",
        builtin: false,
        text: text.slice(0, 20000),
        done: {}
      });
      save();
      toast("اضافه شد.");
      go("#/");
      return;
    }
    var item = state.items.filter(function (it) { return it.id === id; })[0];
    if (!item) return;
    item.title = title.slice(0, 80);
    if (!item.builtin) item.text = text.slice(0, 20000);
    save();
    toast("ذخیره شد.");
    go("#/");
  }

  async function removeItem(id) {
    var ok = await ask("این مورد و تیک‌هایش حذف شود؟");
    if (!ok) return;
    state.items = state.items.filter(function (item) { return item.id !== id; });
    save();
    go("#/");
  }

  function haltAudio() {
    player.token++;
    player.playing = false;
    player.itemId = null;
    player.index = -1;
    if (player.cancel) {
      var cancel = player.cancel;
      player.cancel = null;
      cancel();
    }
    player.audio.pause();
  }

  function playOne(url, token) {
    return new Promise(function (resolve) {
      var audio = player.audio;
      var settled = false;
      function finish(result) {
        if (settled) return;
        settled = true;
        audio.removeEventListener("ended", onEnd);
        audio.removeEventListener("error", onErr);
        if (player.cancel === cancel) player.cancel = null;
        resolve(result);
      }
      function cancel() { finish("cancelled"); }
      function onEnd() { finish(token === player.token ? "ok" : "cancelled"); }
      function onErr() { finish(token === player.token ? "error" : "cancelled"); }
      player.cancel = cancel;
      audio.addEventListener("ended", onEnd);
      audio.addEventListener("error", onErr);
      audio.src = url;
      var started = audio.play();
      if (started && started.then) started.then(function () {}, function () { finish(token === player.token ? "error" : "cancelled"); });
    });
  }

  async function playFrom(item, index) {
    var surah = itemSurah(item);
    var data = window.QURAN && window.QURAN[surah];
    if (!data) { toast("صوت این سوره آماده نیست."); return; }
    var key = bookmarkKey(item);
    haltAudio();
    var token = ++player.token;
    player.itemId = item.id;
    player.playing = true;
    var btn = document.getElementById("playBtn");
    if (btn) btn.textContent = "توقف صوت";
    for (var i = index; i < data.ayahs.length; i++) {
      if (token !== player.token) return;
      player.index = i;
      if (!state.bookmark) state.bookmark = {};
      state.bookmark[key] = i;
      save();
      highlightAyah(i);
      var result;
      try {
        result = await playOne("https://cdn.islamic.network/quran/audio/128/ar.alafasy/" + data.ayahs[i].g + ".mp3", token);
      } catch (e) {
        result = "error";
      }
      if (token !== player.token || result === "cancelled") return;
      if (result !== "ok") {
        player.playing = false;
        var failed = document.getElementById("playBtn");
        if (failed) failed.textContent = "پخش صوت";
        toast("صوت پخش نشد. متن را می‌شود بدون صوت خواند.");
        return;
      }
    }
    if (token === player.token) {
      player.playing = false;
      var doneBtn = document.getElementById("playBtn");
      if (doneBtn) doneBtn.textContent = "پخش صوت";
      document.querySelectorAll(".ayah.playing").forEach(function (node) { node.classList.remove("playing"); });
    }
  }

  function onPlayClick(item) {
    var key = bookmarkKey(item);
    if (player.playing && player.itemId === item.id) {
      haltAudio();
      var btn = document.getElementById("playBtn");
      if (btn) btn.textContent = "ادامهٔ صوت";
      player.itemId = item.id;
      return;
    }
    var start = player.itemId === item.id && player.index >= 0 ? player.index : (state.bookmark[key] || 0);
    playFrom(item, start);
  }

  function highlightAyah(index) {
    document.querySelectorAll(".ayah").forEach(function (node) {
      node.classList.toggle("playing", Number(node.getAttribute("data-i")) === index);
    });
    var current = document.querySelector(".ayah.playing");
    if (current) current.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  function hydrateTranslation(item, token) {
    if (!state.showTranslation || !isQuranLike(item)) return;
    var surah = itemSurah(item);
    ensureTranslation(surah).then(function (map) {
      if (token !== trToken) return;
      if (parseRoute().id !== item.id) return;
      document.querySelectorAll("[data-tr]").forEach(function (node) {
        node.textContent = map[node.getAttribute("data-tr")] || "";
      });
      var status = document.getElementById("trStatus");
      if (status) status.textContent = "ترجمهٔ محمدمهدی فولادوند";
    }).catch(function () {
      if (token !== trToken) return;
      var status = document.getElementById("trStatus");
      if (status) status.textContent = "ترجمه الان دریافت نشد. متن عربی آماده است.";
    });
  }

  function ensureTranslation(surah) {
    var memKey = "map" + surah;
    if (ensureTranslation[memKey]) return Promise.resolve(ensureTranslation[memKey]);
    var storageKey = "chehel-tr-" + surah;
    try {
      var saved = localStorage.getItem(storageKey);
      if (saved) {
        ensureTranslation[memKey] = JSON.parse(saved);
        return Promise.resolve(ensureTranslation[memKey]);
      }
    } catch (e) {}
    return fetch("https://api.alquran.cloud/v1/surah/" + surah + "/fa.fooladvand").then(function (res) {
      if (!res.ok) throw new Error("bad");
      return res.json();
    }).then(function (json) {
      var map = {};
      (json.data.ayahs || []).forEach(function (ayah) { map[ayah.numberInSurah] = ayah.text; });
      ensureTranslation[memKey] = map;
      try { localStorage.setItem(storageKey, JSON.stringify(map)); } catch (e) {}
      return map;
    });
  }

  function updateTitle() {
    var today = isoLocal();
    var left = itemsFor(today).filter(function (item) { return !item.done[today]; }).length;
    document.title = left ? formatHijri(today, false) + " — مانده " + faNum(left) : formatHijri(today, false) + " تمام شد";
  }

  function renderAt(keep) {
    var route = parseRoute();
    var savedY = window.scrollY;
    var sameRead = route.name === "read" && player.itemId && route.id === player.itemId && player.playing;
    if (!(route.name === "read" && player.itemId && route.id === player.itemId)) haltAudio();
    applyTheme();
    updateTitle();
    var body;
    var item = null;
    if (route.name === "home") body = viewHome();
    else if (route.name === "days") body = viewDays();
    else if (route.name === "settings") body = viewSettings();
    else if (route.name === "edit") body = viewEdit(route.id);
    else if (route.name === "adhkar") body = viewAdhkar(route.id);
    else {
      item = state.items.filter(function (it) { return it.id === route.id; })[0] || null;
      body = viewRead(route.id);
    }
    var parts = [topbar(), el("main", { class: "wrap" }, [body]), nav(route.name)];
    document.getElementById("app").replaceChildren.apply(document.getElementById("app"), parts);
    if (keep) window.scrollTo(0, savedY);
    else window.scrollTo(0, 0);
    if (focusId) {
      var target = document.getElementById(focusId);
      focusId = null;
      if (target) target.focus({ preventScroll: true });
    }
    if (sameRead) requestAnimationFrame(function () { highlightAyah(player.index); });
    if (route.name === "read" && item && isQuranLike(item)) hydrateTranslation(item, ++trToken);
  }

  function rerender() { renderAt(true); }

  applyTheme();
  window.addEventListener("hashchange", function () { renderAt(false); });
  window.addEventListener("visibilitychange", maybeNotify);
  setInterval(maybeNotify, 20000);
  if (!location.hash) location.hash = "#/";
  else renderAt(false);
})();
