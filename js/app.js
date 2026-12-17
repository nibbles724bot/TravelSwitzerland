(() => {
  "use strict";
  const ZH = TRIP, { routes } = ZH;
  let days, bases, profile, bookings, packing, weather, sources, places;
  const $ = (s, r = document) => r.querySelector(s);
  const view = $("#view"), mapview = $("#mapview"), sheet = $("#sheet");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const WEEK = "日一二三四五六";

  /* ---------- 語言 ---------- */
  // 把 en.js 的英文疊到 data.js 的結構上
  function english() {
    const E = TRIP_EN;
    let peak = 0;
    return {
      ...ZH, title: E.title, ticketTotal: E.ticketTotal, weather: E.weather, packing: E.packing,
      bases: ZH.bases.map((b, i) => ({ ...b, name: E.bases[i] })),
      profile: ZH.profile.map((p) => p[2] ? [p[0], p[1], E.peaks[peak++]] : p),
      sources: ZH.sources.map(([, u], i) => [E.sources[i], u]),
      bookings: ZH.bookings.map((b, i) => { const [when, name, price, note] = E.bookings[i]; return { ...b, when, name, price, note }; }),
      days: ZH.days.map((d, i) => {
        const e = E.days[i], base = ZH.bases.findIndex((b) => b.name === d.base);
        return {
          ...d, title: e.title, lead: e.lead, food: e.food, rain: e.rain, high: [d.high[0], e.high], base: E.bases[base] ?? null,
          items: d.items.map((x, j) => {
            const [a, b, c, f] = e.items[j];
            return x.type === "place" ? { ...x, name: a, stay: b, text: c, tip: f } : { ...x, from: a, to: b, time: c, note: f };
          }),
        };
      }),
    };
  }
  let lang = "zh", trip = ZH;
  const say = (zh, en) => lang === "en" ? en : zh;
  const nights = (n) => say(`${n} 晚`, `${n} nights`);
  const dayNo = (n) => say(`第 ${n} 天`, `Day ${n}`);
  const langButton = (cls = "") => `<button class="lang ${cls}" data-lang="${say("en", "zh")}" lang="${say("en", "zh-Hant")}" aria-label="${say("Switch to English", "切換成中文")}">${say("EN", "中文")}</button>`;
  function useLang(next) {
    lang = next === "en" ? "en" : "zh";
    trip = lang === "en" ? english() : ZH;
    ({ days, bases, profile, bookings, packing, weather, sources } = trip);
    places = new Map(days.flatMap((d, i) => d.items.filter((x) => x.type === "place").map((x) => [x.id, { ...x, day: i + 1 }])));
    document.documentElement.lang = say("zh-Hant", "en");
    $(".tabs").setAttribute("aria-label", say("主要分頁", "Main sections"));
    mapview.setAttribute("aria-label", say("路線地圖", "Route map"));
    $("#mapchips").setAttribute("aria-label", say("篩選天數", "Filter by day"));
    document.querySelectorAll(".tabs a").forEach((a) => { $("span", a).textContent = tabName(a.dataset.tab); });
    document.querySelectorAll(".lang-slot").forEach((x) => { x.innerHTML = langButton(); });
  }

  /* ---------- 儲存（無痕模式可能無法寫入，忽略即可） ---------- */
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem("swiss14:" + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("swiss14:" + k, JSON.stringify(v)); } catch { /* 略 */ } },
  };
  const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + "T12:00"));
  let start = store.get("start", TRIP.defaultStart);
  if (!validDate(start)) start = TRIP.defaultStart;
  let checked = new Set(store.get("checked", []));
  let current = 0; // 使用者選過的天數，0 代表還沒選

  const dateOf = (n) => { const d = new Date(start + "T12:00"); d.setDate(d.getDate() + n - 1); return d; };
  const MON = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "), DAY = "Sun Mon Tue Wed Thu Fri Sat".split(" ");
  // 英文用「4 Sep」，避免 9/4 被讀成 4 月 9 日
  const md = (n) => { const d = dateOf(n); if (lang === "en") return `${d.getDate()} ${MON[d.getMonth()]}`; return `${d.getMonth() + 1}/${d.getDate()}`; };
  const longDate = (n) => { const d = dateOf(n); if (lang === "en") return `${DAY[d.getDay()]} ${md(n)}`; return `${d.getMonth() + 1} 月 ${d.getDate()} 日 星期${WEEK[d.getDay()]}`; };
  const today = () => {
    const now = new Date(); now.setHours(12, 0, 0, 0);
    const n = Math.round((now - dateOf(1)) / 864e5) + 1;
    return n >= 1 && n <= days.length ? n : 0;
  };

  /* ---------- 圖片 ---------- */
  const src = (key, w = 500) => {
    const p = PHOTOS[key];
    return w < p.w ? p.src.replace("/500px-", `/${w}px-`) : p.src;
  };
  const img = (key, cls, w, alt = "", lazy = true) =>
    `<img class="${cls}" src="${esc(src(key, w))}" alt="${esc(alt)}"${lazy ? ' loading="lazy"' : ""} decoding="async">`;

  const ICON = {
    train: '<path d="M6 3.500h12v13H6zM6 10.500h12M9 13.500h.01M15 13.500h.01M8 16.500 6 21M16 16.500l2 4.500"/>',
    boat: '<path d="M3 13h18l-3 6H6zM6 13V8h9l3 5M10 8V4"/>',
    cable: '<path d="m3 7 18-4M12 5v5M6 10h12v9H6zM12 10v9"/>',
    bus: '<path d="M4 5h16v12H4zM4 11h16M8 17v3M16 17v3"/>',
    walk: '<path d="M13 4.500h.01M9 21l3-7-2-3 1-4 3 3 3 1M12 14l3 3v4"/>',
  };
  for (const k in ICON) ICON[k] = ICON[k].replace(/\.500/g, ".5");
  const MODE = { train: ["火車", "Train"], boat: ["遊船", "Boat"], cable: ["纜車", "Cable car"], bus: ["公車", "Bus"], walk: ["步行", "Walk"] };
  const PASS = { free: ["通票全含", "Pass covers it"], cut: ["通票有折扣", "Pass discount"], pay: ["需另付訂位", "Reservation fee"] };

  /* ---------- 總覽 ---------- */
  // 兩點之間用餘弦曲線相連，山頭會是圓的
  const ridge = [...ZH.profile, [15, 432]].flatMap(([d, a], i, all) => {
    const next = all[i + 1];
    if (!next) return [[d, a]];
    return Array.from({ length: 14 }, (_, k) => [d + (next[0] - d) * (k / 14), a + (next[1] - a) * (1 - Math.cos(Math.PI * k / 14)) / 2]);
  });

  // 以實際像素繪製，文字才不會被拉伸。pad 讓第一天與最後一天也能滑到畫面中央
  function profileSVG(width, height, step, pad) {
    const floor = height - 40;
    const X = (d) => pad + (d - 1) * step, Y = (a) => floor - 22 - ((a - 400) / 3054) * (floor - 78);
    const line = `M0 ${Y(432)}` + ridge.map(([d, a]) => `L${X(d).toFixed(1)} ${Y(a).toFixed(1)}`).join("") + `L${width} ${Y(432)}L${width} ${height}L0 ${height}Z`;
    const snow = Y(2780), drips = Math.ceil(width / 14);
    const face = ([d, a]) => `<g class="face" transform="translate(${X(d)} ${Y(a) + 66})"><circle cx="-6" r="1.7"/><circle cx="6" r="1.7"/><path d="M-3 3q3 3.500 6 0"/><circle class="blush" cx="-10.500" cy="4" r="2.600"/><circle class="blush" cx="10.500" cy="4" r="2.600"/></g>`.replace(/(\d)\.(\d)00/g, "$1.$2");
    return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">
      <defs><clipPath id="ridge"><path d="${line}"/></clipPath></defs>
      <path class="ridge" d="${line}"/>
      <path class="snowcap" clip-path="url(#ridge)" d="M0 0H${width}V${snow}${"q-3.5 9-7 0t-7 0".repeat(drips)}Z"/>
      ${profile.filter((p) => p[2] && p[0] % 1 === .5).map(face).join("")}
      <rect class="band" width="${step - 12}" y="${height - 36}" height="30" rx="15"/>
      ${profile.filter((p) => p[2] && (step > 130 || p[1] !== 2033)).map(([d, a, n]) => `<text class="peak" x="${X(d)}" y="${Y(a) - 25}">${n}<tspan x="${X(d)}" dy="16">${a.toLocaleString()} m</tspan></text>`).join("")}
      ${days.map((_, i) => `<text class="day" x="${X(i + 1.5)}" y="${height - 15}">${i + 1}</text>`).join("")}
    </svg>`;
  }

  const signpost = (n) => {
    const d = days[n - 1];
    return `<a class="signpost" href="#/plan/${n}"><span><i class="num" style="font-style:normal">${n}</i>
      <span><b>${esc(d.title)}</b><small>${longDate(n)}</small></span><i class="num alt" style="font-style:normal">${d.high[0].toLocaleString()} m</i></span></a>`;
  };

  function renderHome() {
    let shown = current || today() || 4; // 還沒選過就停在全程最高點
    view.innerHTML = `
      <div class="first"><header class="summit">
        <div class="summit-head"><div class="titlebar"><h1>${trip.title}</h1>${langButton("inline")}</div><p>${say(`${longDate(1)}到 ${md(14)}，蘇黎世進出`, `${longDate(1)} to ${longDate(14)}, from Zurich`)}</p></div>
        <div class="profile" role="slider" tabindex="0" aria-label="${say("全程海拔剖面，選擇天數", "Trip elevation profile, choose a day")}" aria-valuemin="1" aria-valuemax="14"></div>
        <div class="scrub"></div>
      </header>
      <div class="datebar"><label for="start">${say("抵達日", "Arrival")}</label><input id="start" type="date" value="${start}">
        <span class="quiet">${say("全站日期會跟著改", "Updates every date")}</span></div></div>
      <div class="page home-cols">
        <section class="section"><h2>${say("住宿五個點，共 13 晚", "Five bases, 13 nights")}</h2><ul class="bases">
          ${bases.map((b) => `<li><a href="#/plan/${b.from}"><span><b>${b.name}</b> ${b.local === b.name ? "" : `<span class="quiet">${b.local}</span>`}</span><span class="quiet num">${say(`${md(b.from)} 入住`, `from ${md(b.from)}`)}</span><span class="num">${nights(b.nights)}</span></a></li>`).join("")}
        </ul><p class="quiet" style="margin-top:14px">${say("格林德瓦和策馬特各留了彈性。哪天放晴，就把高山行程換到那天。", "Grindelwald and Zermatt have room to spare. Save the high peaks for whichever day is clear.")}</p></section>
        <section class="section daylist"><h2>${say("每天去哪裡", "Day by day")}</h2><ul>
          ${days.map((d, i) => `<li><a href="#/plan/${i + 1}">${img(d.hero, "", 250)}<span><span class="quiet">${dayNo(i + 1)}${say("，", ", ")}${md(i + 1)}</span><b>${esc(d.title)}</b></span></a></li>`).join("")}
        </ul></section>
      </div>`;
    const el = $(".profile");
    let step = 0, scrolling = false, labels = [];
    // 只顯示完整落在畫面內的山名與天數，避免被螢幕邊緣切掉
    const showLabels = () => {
      const l = el.scrollLeft + 6, r = el.scrollLeft + el.clientWidth - 6;
      for (const [t, a, b] of labels) t.classList.toggle("off", a < l || b > r);
    };
    const draw = () => {
      el.classList.remove("live"); // 重畫時不播淡出
      const w = el.clientWidth;
      scrolling = w < 1000;
      step = scrolling ? 96 : w / 14;
      const pad = scrolling ? (w - step) / 2 : 0;
      $(".scrub").innerHTML ||= signpost(shown);
      // 手機上讓第一個畫面剛好填滿到底部分頁列，下一段標題才不會被切到
      const used = ["summit-head", "scrub", "datebar"].reduce((h, c) => h + $("." + c).offsetHeight, 0);
      const room = innerWidth < 900 ? innerHeight - $(".tabs").offsetHeight - used : innerHeight * .4;
      el.innerHTML = profileSVG(step * 14 + pad * 2, Math.round(Math.min(500, Math.max(220, room))), step, pad);
      labels = [...el.querySelectorAll("text")].map((t) => { const b = t.getBBox(); return [t, b.x, b.x + b.width]; });
      el._pad = pad;
      pick(shown);
      el.scrollLeft = (shown - 1) * step;
      showLabels();
    };
    const pick = (n) => {
      const changed = n !== shown || !$(".scrub").innerHTML;
      if (n !== shown) shown = current = n;
      $(".band", el).setAttribute("x", el._pad + step * (n - 1) + 6);
      el.querySelectorAll(".day").forEach((x, i) => x.classList.toggle("on", i === n - 1));
      el.setAttribute("aria-valuenow", n);
      el.setAttribute("aria-valuetext", say(`第 ${n} 天，${days[n - 1].title}，最高 ${days[n - 1].high[0]} 公尺`, `Day ${n}, ${days[n - 1].title}, highest point ${days[n - 1].high[0]} metres`));
      if (changed) $(".scrub").innerHTML = signpost(n);
    };
    const clamp = (n) => Math.min(14, Math.max(1, n));
    const moveTo = (n) => {
      if (scrolling) el.scrollTo({ left: (n - 1) * step, behavior: calm() ? "auto" : "smooth" });
      else pick(n);
    };
    draw();
    el.onscroll = () => { if (!el.isConnected) return; el.classList.add("live"); showLabels(); if (scrolling) pick(clamp(Math.round(el.scrollLeft / step) + 1)); };
    el.onclick = (e) => moveTo(clamp(Math.ceil((e.clientX - el.getBoundingClientRect().left + el.scrollLeft - el._pad) / step)));
    el.onpointermove = (e) => { if (!scrolling && e.pointerType === "mouse") el.onclick(e); };
    el.onkeydown = (e) => {
      const to = { ArrowRight: shown + 1, ArrowUp: shown + 1, ArrowLeft: shown - 1, ArrowDown: shown - 1, Home: 1, End: 14 }[e.key];
      if (to !== undefined) { e.preventDefault(); moveTo(clamp(to)); }
      if (e.key === "Enter") location.hash = `#/plan/${shown}`;
    };
    redraw = draw;
    document.fonts?.ready.then(() => { if (el.isConnected) draw(); }); // 字型載入後文字寬度會變
    $("#start").onchange = (e) => {
      if (!validDate(e.target.value)) return;
      start = e.target.value; store.set("start", start);
      const y = scrollY; renderHome(); scrollTo(0, y); $("#start").focus({ preventScroll: true });
    };
  }
  let redraw = null, lastW = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== lastW) { lastW = innerWidth; redraw?.(); map?.invalidateSize(); } });

  /* ---------- 行程 ---------- */
  const chips = (active, attr) => days.map((_, i) => attr(i + 1, i + 1 === active)).join("");
  function renderDay(n) {
    current = n;
    const d = days[n - 1], t = today();
    const oldStrip = $(".planhead .strip")?.scrollLeft;
    const item = (x) => x.type === "place"
      ? `<li><button class="stop" data-place="${x.id}"><span><span class="num">${x.at}</span><b>${esc(x.name)}</b><span class="quiet">${x.local === x.name ? "" : esc(x.local) + say("，", ", ")}${esc(x.stay)}</span></span>${img(x.photo, "", 250)}</button></li>`
      : `<li class="move"><div class="leg"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[x.mode]}</svg><b>${say(...MODE[x.mode])}${say("，", ", ")}${esc(x.time)}</b> ${x.pass ? `<span class="tag ${x.pass}">${say(...PASS[x.pass])}</span>` : ""}<br>${esc(x.from)}${say("到", " to ")}${esc(x.to)}<br><span class="quiet">${esc(x.note)}</span></div></li>`;
    view.innerHTML = `
      <div class="planhead"><nav class="strip" aria-label="${say("選擇天數", "Choose a day")}">
        ${chips(n, (i, on) => `<a class="chip${i === t ? " today" : ""}" href="#/plan/${i}" aria-label="${dayNo(i)}${i === t ? say("，今天", ", today") : ""}"${on ? ' aria-current="page"' : ""}>${i}<small>${md(i)}</small></a>`)}
      </nav>${langButton("inline")}</div>
      <article class="dayview fade">
        <div class="dayside">${img(d.hero, "dayhero", 960, "", false)}
          <header class="dayintro"><p class="quiet">${dayNo(n)}${say("，", ", ")}${longDate(n)}</p><h1>${esc(d.title)}</h1><p>${esc(d.lead)}</p>
          <p class="plaque"><span>${esc(d.high[1])}</span><span class="num">${d.high[0].toLocaleString()} m</span></p>
          <p class="quiet" style="margin-top:12px">${d.base ? say(`今晚住${d.base}`, `Tonight: ${d.base}`) : say("今天搭機離開", "You fly home today")}</p></header></div>
        <div><ol class="stops">${d.items.map(item).join("")}</ol>
          <dl class="notes"><div><dt>${say("今天吃什麼", "What to eat")}</dt><dd>${esc(d.food)}</dd></div><div><dt>${say("天氣不好的話", "If the weather is bad")}</dt><dd>${esc(d.rain)}</dd></div></dl>
          <div class="pager">${n > 1 ? `<a class="btn alt" href="#/plan/${n - 1}">${say("前一天", "Previous day")}</a>` : ""}${n < 14 ? `<a class="btn" href="#/plan/${n + 1}">${say("後一天", "Next day")}</a>` : ""}</div></div>
      </article>`;
    const strip = $(".planhead .strip"), on = $("[aria-current]", strip);
    if (oldStrip != null) strip.scrollLeft = oldStrip;
    strip.scrollTo({ left: on.offsetLeft - strip.clientWidth / 2 + 24, behavior: oldStrip != null && !calm() ? "smooth" : "auto" });
  }
  // 左右滑動換天
  let sw = null;
  view.addEventListener("touchstart", (e) => {
    sw = route().tab === "plan" && e.touches.length === 1 && !e.target.closest(".strip") ? [e.touches[0].clientX, e.touches[0].clientY] : null;
  }, { passive: true });
  view.addEventListener("touchend", (e) => {
    if (!sw) return;
    const dx = e.changedTouches[0].clientX - sw[0], dy = e.changedTouches[0].clientY - sw[1], x0 = sw[0];
    sw = null;
    if (x0 < 24 || x0 > innerWidth - 24 || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return; // 邊緣留給系統返回手勢
    const n = current + (dx < 0 ? 1 : -1);
    if (n >= 1 && n <= 14) location.hash = `#/plan/${n}`;
  }, { passive: true });

  /* ---------- 地點面板 ---------- */
  function openSheet(id) {
    const p = places.get(id), c = PHOTOS[p.photo];
    if (!p || sheet.open) return;
    $(".sheet-body").innerHTML = `<div class="grab"></div>
      <button class="sheet-close" aria-label="${say("關閉", "Close")}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 4 12 12M16 4 4 16"/></svg></button>
      ${img(p.photo, "sheet-photo", 960, p.name, false)}
      <div class="sheet-text"><h2 id="sheet-title">${esc(p.name)}</h2>${p.local === p.name ? "" : `<span class="quiet">${esc(p.local)}</span>`}
        <dl class="facts"><div><dt>${say("海拔", "Elevation")}</dt><dd class="num">${p.alt.toLocaleString()} m</dd></div><div><dt>${say("停留", "Time here")}</dt><dd>${esc(p.stay)}</dd></div><div><dt>${say("安排在", "Planned for")}</dt><dd>${dayNo(p.day)}${say(" ", ", ")}${p.at}</dd></div></dl>
        <p>${esc(p.text)}</p><p class="tip">${esc(p.tip)}</p>
        <a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.local + ", " + (p.id === "tirano" ? "Italy" : "Switzerland"))}">${say("在 Google 地圖開啟", "Open in Google Maps")}</a>
        <p class="credit">${say("照片：", "Photo: ")}<a target="_blank" rel="noopener" href="${esc(c.page)}">${esc(c.by)}</a>${say("，", ", ")}${esc(c.lic)}</p></div>`;
    sheet.style.transform = "";
    sheet.showModal();
    $(".sheet-body").scrollTop = 0;
    history.pushState({ sheet: id }, "");
  }
  const closeSheet = () => { if (history.state?.sheet) history.back(); else sheet.close(); };
  addEventListener("popstate", () => { if (sheet.open && !history.state?.sheet) sheet.close(); });
  sheet.addEventListener("cancel", (e) => { e.preventDefault(); closeSheet(); });
  sheet.addEventListener("click", (e) => { if (e.target === sheet || e.target.closest(".sheet-close")) closeSheet(); });
  // 往下拖曳關閉
  let drag = null;
  sheet.addEventListener("touchstart", (e) => { drag = innerWidth < 900 && $(".sheet-body").scrollTop <= 0 ? { y: e.touches[0].clientY, dy: 0 } : null; }, { passive: true });
  sheet.addEventListener("touchmove", (e) => {
    if (!drag) return;
    drag.dy = e.touches[0].clientY - drag.y;
    if (drag.dy > 0) { e.preventDefault(); sheet.style.transform = `translateY(${drag.dy}px)`; } else if (drag.dy < -6) { sheet.style.transform = ""; drag = null; }
  }, { passive: false });
  const endDrag = () => { if (!drag) return; const far = drag.dy > 110; drag = null; if (far) closeSheet(); else sheet.style.transform = ""; };
  sheet.addEventListener("touchend", endDrag);
  sheet.addEventListener("touchcancel", endDrag);
  view.addEventListener("click", (e) => { const b = e.target.closest("[data-place]"); if (b) openSheet(b.dataset.place); });

  /* ---------- 地圖（開啟分頁時才載入 Leaflet） ---------- */
  let map = null, layer = null, loading = null, mapDay = 0;
  const CDN = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min";
  const loadLeaflet = () => loading ||= new Promise((ok, no) => {
    const css = Object.assign(document.createElement("link"), { rel: "stylesheet", href: CDN + ".css", integrity: "sha384-c6Rcwz4e4CITMbu/NBmnNS8yN2sC3cUElMEMfP3vqqKFp7GOYaaBBCqmaWBjmkjb", crossOrigin: "anonymous" });
    const js = Object.assign(document.createElement("script"), { src: CDN + ".js", integrity: "sha384-NElt3Op+9NBMCYaef5HxeJmU4Xeard/Lku8ek6hoPTvYkQPh3zLIrJP7KiRocsxO", crossOrigin: "anonymous", onload: ok, onerror: () => { loading = null; js.remove(); css.remove(); no(); } });
    document.head.append(css, js);
  });
  async function showMap() {
    const msg = $("#mapmsg");
    $("#mapchips").innerHTML = `<button class="chip all" data-day="0">${say("全程", "All")}</button>` + chips(0, (i) => `<button class="chip" data-day="${i}" aria-label="${dayNo(i)}">${i}<small>${md(i)}</small></button>`);
    try { if (!window.L) { msg.hidden = false; msg.textContent = say("地圖載入中", "Loading the map"); await loadLeaflet(); } msg.hidden = true; }
    catch { msg.hidden = false; msg.textContent = say("地圖需要網路。連上網路後，再點一次「地圖」。", "The map needs an internet connection. Once you're online, tap Map again."); return; }
    if (mapview.hidden) return;
    if (!map) {
      map = L.map("map", { zoomControl: false, minZoom: 7, maxZoom: 17 });
      L.control.zoom({ position: "bottomright", zoomInTitle: say("放大", "Zoom in"), zoomOutTitle: say("縮小", "Zoom out") }).addTo(map);
      L.tileLayer("https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-grau/default/current/3857/{z}/{x}/{y}.jpeg", { maxZoom: 17, opacity: .65, attribution: say("底圖", "Map") + ' © <a href="https://www.swisstopo.admin.ch/">swisstopo</a>' + say("，連線為示意", ", route lines are approximate") }).addTo(map);
      layer = L.featureGroup().addTo(map);
    }
    map.invalidateSize();
    drawMap(mapDay);
  }
  function drawMap(n) {
    mapDay = n;
    $("#mapchips").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.day === n)));
    const on = $('#mapchips [aria-pressed="true"]'), strip = $("#mapchips");
    strip.scrollTo({ left: on.offsetLeft - strip.clientWidth / 2 + 24 });
    layer.clearLayers();
    const pick = n ? [n] : days.map((_, i) => i + 1);
    for (const d of pick) {
      L.polyline(routes[d], { color: "#fff", weight: 7, opacity: .9, interactive: false }).addTo(layer);
      L.polyline(routes[d], { color: "#e0688c", weight: 3.5, interactive: false }).addTo(layer);
    }
    const pin = (html, cls, size) => L.divIcon({ html, className: "pin " + cls, iconSize: size, iconAnchor: [size[0] / 2, size[1] / 2] });
    if (n) {
      days[n - 1].items.filter((x) => x.type === "place").forEach((p, i) =>
        L.marker([p.lat, p.lng], { icon: pin(i + 1, "", [34, 34]), title: p.name, alt: p.name }).on("click", () => openSheet(p.id)).addTo(layer));
    } else {
      bases.forEach((b) => L.marker([b.lat, b.lng], { icon: pin(`${b.name} ${nights(b.nights)}`, "base", [84, 28]), title: b.name, alt: b.name }).on("click", () => drawMap(b.from)).addTo(layer));
    }
    map.fitBounds(layer.getBounds(), { padding: [44, 44], maxZoom: 15, animate: false });
  }
  $("#mapchips").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b && map) drawMap(+b.dataset.day); });

  /* ---------- 訂票與準備 ---------- */
  const box = (id, inner) => `<label class="check"><input type="checkbox" data-check="${esc(id)}"${checked.has(id) ? " checked" : ""}>${inner}</label>`;
  view.addEventListener("change", (e) => {
    const id = e.target.dataset.check;
    if (!id) return;
    e.target.checked ? checked.add(id) : checked.delete(id);
    store.set("checked", [...checked]);
  });
  function renderBook() {
    const groups = [...new Set(bookings.map((b) => b.when))];
    view.innerHTML = `<div class="page"><div class="titlebar"><h1 class="screen-title">${say("訂票", "Bookings")}</h1>${langButton("inline")}</div><p>${say("依該動手的時間排好，訂完就打勾。", "In the order you need to act. Tick each one off when it's booked.")}</p>
      <div class="total"><span>${say("每人交通與登山票券", "Transport and mountain tickets per person")}</span><span class="num">${trip.ticketTotal}</span><span>${say("含 15 天通票，不含機票、住宿、餐食與選配項目。", "Includes the 15-day pass. Flights, hotels, food and optional items are extra.")}</span></div>
      <div class="two">${groups.map((g) => `<section class="section"><h2>${g}</h2><ul class="checks">${bookings.filter((b) => b.when === g).map((b) => `<li>
        ${box("book:" + b.id, `<span class="booking"><b>${esc(b.name)}</b><span class="num">${b.id === "hotel" ? "" : esc(b.price)}</span>${b.id === "hotel" ? `<span class="full">${esc(b.price)}</span>` : ""}<span class="full quiet">${b.kind === "估" ? say("估算。", "Estimate. ") : ""}${esc(b.note)}</span></span>`)}
        ${b.url || b.day ? `<div class="booklinks">${b.url ? `<a href="${esc(b.url)}" target="_blank" rel="noopener">${say("官方網站", "Official site")}</a>` : ""}${b.day ? `<a href="#/plan/${b.day}">${say(`看第 ${b.day} 天`, `See day ${b.day}`)}</a>` : ""}</div>` : ""}</li>`).join("")}</ul></section>`).join("")}</div>
      <p class="quiet section">${say("票價於 2026 年 12 月查詢，部分為 2026 年價格或估算，付款前以官方網站為準。", "Prices were checked in December 2026. Some are 2026 fares or estimates, so confirm on the official site before you pay.")}</p></div>`;
  }
  function renderPrep() {
    view.innerHTML = `<div class="page"><div class="titlebar"><h1 class="screen-title">${say("準備", "Prepare")}</h1>${langButton("inline")}</div><div class="two">
      <section class="section"><h2>${say("九月的天氣", "September weather")}</h2><table class="wx"><tbody>${weather.map((w) => `<tr><th scope="row">${w[0]}<br><span class="quiet">${w[2]}</span></th><td class="num">${w[1]}</td></tr>`).join("")}</tbody></table>
        <p class="quiet" style="margin-top:12px">${say("氣溫為約略範圍。九月中日出約 7 點、日落約 19:40。高山可能下雪，健行前看步道狀態。", "Temperatures are approximate. In mid-September the sun rises around 7:00 and sets around 19:40. It can snow up high, so check trail conditions before you hike.")}</p></section>
      <section class="section prose"><h2>${say("入境與通票", "Entry and rail pass")}</h2>
        <p>${say("持台灣護照免簽，任 180 天內可停留申根區 90 天。入境時會登錄 EES，採集指紋與臉部影像。", "Taiwan passport holders can stay in the Schengen Area visa-free for 90 days in any 180. At the border, EES records your fingerprints and a photo of your face.")}</p>
        <p>${say("ETIAS 旅行許可目前規劃 2027 年第二季啟用，確切日期還沒公布。九月出發很可能需要，七月先到歐盟官網確認，只在官方網站申請。", "The ETIAS travel authorisation is planned for the second quarter of 2027, with no exact date yet. You'll probably need it for September. Check the EU's official site in July, and apply only there.")}</p>
        <p>${say("Swiss Travel Pass 沒有 14 天版本，買連續 15 天最剛好，涵蓋第 1 天到第 14 天。上車直接坐，查票時出示 QR code 與護照。", "There's no 14-day Swiss Travel Pass, so the 15 consecutive days version fits best and covers day 1 to day 14. Just board, and show your QR code and passport when asked.")}</p></section>
      ${packing.map(([g, list], gi) => `<section class="section"><h2>${g}</h2><ul class="checks">${list.map((x, xi) => `<li>${box("pack:" + ZH.packing[gi][1][xi], `<span class="t">${esc(x)}</span>`)}</li>`).join("")}</ul></section>`).join("")}
      <section class="section prose"><h2>${say("到當地之後", "Once you're there")}</h2>
        <p>${say("超市與商店週日多半休息，大車站和機場裡的照常營業。週六傍晚前先補好貨。", "Most shops and supermarkets close on Sundays, except in big stations and airports. Stock up before Saturday evening.")}</p>
        <p>${say("瑞士用瑞士法郎，刷卡幾乎通行。第 11 天到蒂拉諾才會用到歐元。", "Switzerland uses Swiss francs, and cards work almost everywhere. You'll only need euros in Tirano on day 11.")}</p>
        <p>${say("九月的第三個星期日是聯邦感恩祈禱日，商店休息。", "The third Sunday in September is the Federal Day of Thanksgiving, and shops are closed.")}</p></section>
      <section class="section"><h2>${say("緊急電話", "Emergency numbers")}</h2><div class="sos">
        ${[["112", say("通用求救", "Any emergency")], ["144", say("救護車", "Ambulance")], ["1414", say("Rega 山區直升機救援", "Rega air rescue")], ["117", say("警察", "Police")]].map(([n, t]) => `<a href="tel:${n}"><span class="num">${n}</span>${t}</a>`).join("")}</div></section></div>
      <section class="section"><h2>${say("資料來源", "Sources")}</h2>
        <details><summary>${say("票價與班次", "Prices and timetables")}</summary><ul>${sources.map(([n, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a></li>`).join("")}</ul></details>
        <details><summary>${say("照片作者與授權", "Photo credits and licences")}</summary><ul>${[...places.values()].map((p) => { const c = PHOTOS[p.photo]; return `<li>${esc(p.name)}${say("：", ": ")}<a href="${esc(c.page)}" target="_blank" rel="noopener">${esc(c.by)}</a>${say("，", ", ")}${c.licUrl ? `<a href="${esc(c.licUrl)}" target="_blank" rel="noopener">${esc(c.lic)}</a>` : esc(c.lic)}</li>`; }).join("")}</ul></details></section></div>`;
  }

  /* ---------- 路由 ---------- */
  const TABS = { home: ["總覽", "Overview"], plan: ["行程", "Plan"], map: ["地圖", "Map"], book: ["訂票", "Bookings"], prep: ["準備", "Prepare"] };
  const tabName = (k) => say(...TABS[k]);
  const route = () => {
    const [, tab, n] = location.hash.split("/");
    const day = Number(n);
    return { tab: Object.hasOwn(TABS, tab) ? tab : "home", day: Number.isInteger(day) && day >= 1 && day <= 14 ? day : 0 };
  };
  const scrolls = {};
  let prev = null;
  function go() {
    const { tab, day: asked } = route(), day = asked || today() || current || 1, key = tab === "plan" ? `plan${day}` : tab;
    if (key === prev) return;
    if (sheet.open) sheet.close();
    redraw = null;
    document.querySelectorAll(".tabs a").forEach((a) => a.dataset.tab === tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    mapview.hidden = tab !== "map";
    view.hidden = tab === "map";
    if (tab === "home") renderHome();
    if (tab === "plan") renderDay(day);
    if (tab === "map") showMap();
    if (tab === "book") renderBook();
    if (tab === "prep") renderPrep();
    const site = say("｜瑞士 14 天", " | Switzerland 14 days");
    document.title = tab === "plan" ? `${dayNo(current)} ${days[current - 1].title}${site}` : tab === "home" ? trip.title : `${tabName(tab)}${site}`;
    scrollTo(0, scrolls[key] && tab !== "plan" ? scrolls[key] : 0);
    if (prev) view.focus({ preventScroll: true });
    prev = key;
  }
  addEventListener("scroll", () => { if (prev) scrolls[prev] = scrollY; }, { passive: true });
  // 再點一次目前分頁會回到頂端；地圖載入失敗時則重試
  $(".tabs").addEventListener("click", (e) => {
    const a = e.target.closest("a[aria-current]");
    if (!a) return;
    e.preventDefault();
    if (a.dataset.tab === "map") showMap(); else scrollTo({ top: 0, behavior: calm() ? "auto" : "smooth" });
  });
  history.scrollRestoration = "manual";
  addEventListener("hashchange", go);

  // 切換語言：停在同一頁、同一個位置
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-lang]");
    if (!b) return;
    const y = scrollY, desk = b.closest(".tabs");
    useLang(b.dataset.lang);
    store.set("lang", lang);
    const url = new URL(location.href);
    if (url.searchParams.has("lang")) { url.searchParams.delete("lang"); history.replaceState(history.state, "", url); }
    if (map) { map.remove(); map = layer = null; }
    prev = null;
    go();
    scrollTo(0, y);
    (desk ? $(".tabs .lang") : [...document.querySelectorAll(".lang")].find((x) => x.offsetParent && !x.closest(".tabs")))?.focus({ preventScroll: true });
  });
  // 網址帶 ?lang=en 或 ?lang=zh 可直接指定語言，方便分享
  const asked = new URLSearchParams(location.search).get("lang");
  useLang(["en", "zh"].includes(asked) ? asked : store.get("lang", "zh"));
  go();

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
