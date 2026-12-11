/* ============================================================================
 * Clash Royal API v3 — Main Application Logic (app.js)
 * ============================================================================ */

(function () {
  const qs = new URLSearchParams(window.location.search);

  const state = {
    mode: qs.get("clan") ? "clan" : "player",
    tag: (qs.get("clan") || qs.get("tag") || "").replace(/^#/, "").toUpperCase(),
    tab: qs.get("tab") || "deck",
    focusBattle: parseInt(qs.get("battle") || "-1", 10),
    cid: qs.get("cid") || "",
    sig: qs.get("sig") || "",
    rarityFilter: "all",
    player: null,
    battles: null,
    chests: null,
    clan: null,
    lastBlob: null,
    lastMeta: null,
    deferredPrompt: null,
  };

  /* ==========================================================================
   * 1) الوضع الفاتح الافتراضي + زر الوضع الليلي
   * ========================================================================== */
  const themeBtn = document.getElementById("themeToggleBtn");
  const metaTheme = document.getElementById("metaThemeColor");

  function applyTheme(theme) {
    const t = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", t);
    try {
      localStorage.setItem(APP_CONFIG.STORAGE_KEYS.THEME, t);
    } catch {}
    if (themeBtn) {
      themeBtn.textContent = t === "dark" ? "☀️ فاتح" : "🌙 ليلي";
    }
    if (metaTheme) {
      metaTheme.setAttribute("content", t === "dark" ? "#0b1120" : "#ffffff");
    }
  }

  const savedTheme = (() => {
    try {
      return localStorage.getItem(APP_CONFIG.STORAGE_KEYS.THEME) || "light";
    } catch {
      return "light";
    }
  })();
  applyTheme(savedTheme);

  if (themeBtn) {
    themeBtn.onclick = () => {
      const current = document.documentElement.getAttribute("data-theme") || "light";
      applyTheme(current === "dark" ? "light" : "dark");
    };
  }

  /* ==========================================================================
   * 2) PWA Service Worker + Install Button
   * ========================================================================== */
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }

  window.addEventListener("load", () => {
    if (window.Telegram && window.Telegram.WebApp) {
      try {
        window.Telegram.WebApp.ready();
        window.Telegram.WebApp.expand();
      } catch {}
    }
  });

  const installBtn = document.getElementById("installAppBtn");
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    state.deferredPrompt = e;
    installBtn.style.display = "inline-flex";
  });

  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;

  if (isIos && !isStandalone) {
    installBtn.style.display = "inline-flex";
  }

  installBtn.onclick = async () => {
    if (state.deferredPrompt) {
      state.deferredPrompt.prompt();
      const choice = await state.deferredPrompt.userChoice;
      if (choice && choice.outcome === "accepted") {
        installBtn.style.display = "none";
        showToast("✅ جاري تثبيت التطبيق...");
      }
      state.deferredPrompt = null;
    } else if (isIos) {
      document.getElementById("iosInstallModal").classList.add("open");
    }
  };

  document.getElementById("closeIosModalBtn").onclick = () => {
    document.getElementById("iosInstallModal").classList.remove("open");
  };

  document.getElementById("homeLogoBtn").onclick = () => {
    state.tag = "";
    state.player = null;
    document.getElementById("tagInput").value = "";
    updateUrl({});
    renderWelcomeScreen();
  };

  /* ==========================================================================
   * 3) خانة المفضلة (متعددة) + خانة سجل البحث
   * ========================================================================== */
  function getHistory() {
    try {
      const arr = JSON.parse(localStorage.getItem(APP_CONFIG.STORAGE_KEYS.HISTORY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function setHistory(list) {
    try {
      localStorage.setItem(APP_CONFIG.STORAGE_KEYS.HISTORY, JSON.stringify(list.slice(0, 10)));
    } catch {}
  }

  function saveHistoryItem(type, tag, name) {
    const list = getHistory().filter((item) => !(item.type === type && item.tag === tag));
    list.unshift({ type, tag, name: name || `#${tag}` });
    setHistory(list);
    renderQuickAccessBoxes();
  }

  function removeHistoryItem(type, tag) {
    const list = getHistory().filter((item) => !(item.type === type && item.tag === tag));
    setHistory(list);
    renderQuickAccessBoxes();
  }

  function getFavorites() {
    try {
      const arr = JSON.parse(localStorage.getItem(APP_CONFIG.STORAGE_KEYS.FAVORITES) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function setFavorites(list) {
    try {
      localStorage.setItem(APP_CONFIG.STORAGE_KEYS.FAVORITES, JSON.stringify(list.slice(0, 12)));
    } catch {}
  }

  function isFavorite(type, tag) {
    return getFavorites().some((item) => item.type === type && item.tag === tag);
  }

  function toggleFav(type, tag, name) {
    const list = getFavorites();
    if (isFavorite(type, tag)) {
      setFavorites(list.filter((item) => !(item.type === type && item.tag === tag)));
      showToast("تمت الإزالة من المفضلة");
    } else {
      list.unshift({ type, tag, name: name || `#${tag}` });
      setFavorites(list);
      showToast("⭐ تمت الإضافة إلى خانة المفضلة");
    }
    renderQuickAccessBoxes();
    updateFavButtonState();
  }

  function updateFavButtonState() {
    const btn = document.getElementById("favProfileBtn");
    if (!btn) return;
    const active = isFavorite(state.mode, state.tag);
    btn.classList.toggle("fav-active", active);
    btn.textContent = active ? "⭐ في المفضلة" : "☆ إضافة للمفضلة";
  }

  function openSavedEntry(type, tag) {
    setSearchMode(type);
    document.getElementById("tagInput").value = tag;
    if (type === "clan") loadClanStandalone(tag);
    else loadAll(tag);
  }

  function renderQuickAccessBoxes() {
    const favListEl = document.getElementById("favoritesList");
    const histListEl = document.getElementById("historyList");
    const favCountEl = document.getElementById("favCount");
    const histCountEl = document.getElementById("histCount");
    const clearFavBtn = document.getElementById("clearFavBtn");
    const clearHistBtn = document.getElementById("clearHistBtn");

    const favs = getFavorites();
    const hist = getHistory();

    if (favCountEl) favCountEl.textContent = String(favs.length);
    if (histCountEl) histCountEl.textContent = String(hist.length);
    if (clearFavBtn) clearFavBtn.style.display = favs.length ? "inline-block" : "none";
    if (clearHistBtn) clearHistBtn.style.display = hist.length ? "inline-block" : "none";

    // خانة المفضلة
    if (!favs.length) {
      favListEl.innerHTML = '<span class="qa-empty">لا توجد عناصر في المفضلة بعد — اضغط "☆ إضافة للمفضلة" داخل أي حساب لحفظه هنا.</span>';
    } else {
      favListEl.innerHTML = favs
        .map(
          (it) => `
          <span class="qa-chip is-fav">
            <button type="button" class="qa-chip-main" data-open-type="${esc(it.type)}" data-open-tag="${esc(it.tag)}">
              <span>${it.type === "clan" ? "🛡" : "⭐"} ${esc(it.name)}</span>
              <span class="qa-chip-tag">#${esc(it.tag)}</span>
            </button>
            <button type="button" class="qa-chip-del" title="إزالة" data-del-fav-type="${esc(it.type)}" data-del-fav-tag="${esc(it.tag)}">×</button>
          </span>`
        )
        .join("");
    }

    // خانة سجل البحث
    if (!hist.length) {
      histListEl.innerHTML = '<span class="qa-empty">سجل البحث فارغ حالياً — ستظهر هنا آخر الحسابات والكلانات التي تبحث عنها.</span>';
    } else {
      histListEl.innerHTML = hist
        .map(
          (it) => `
          <span class="qa-chip">
            <button type="button" class="qa-chip-main" data-open-type="${esc(it.type)}" data-open-tag="${esc(it.tag)}">
              <span>${it.type === "clan" ? "🛡" : "👤"} ${esc(it.name)}</span>
              <span class="qa-chip-tag">#${esc(it.tag)}</span>
            </button>
            <button type="button" class="qa-chip-del" title="حذف من السجل" data-del-hist-type="${esc(it.type)}" data-del-hist-tag="${esc(it.tag)}">×</button>
          </span>`
        )
        .join("");
    }

    document.querySelectorAll("[data-open-tag]").forEach((btn) => {
      btn.onclick = () => openSavedEntry(btn.getAttribute("data-open-type"), btn.getAttribute("data-open-tag"));
    });

    document.querySelectorAll("[data-del-fav-tag]").forEach((btn) => {
      btn.onclick = () => {
        const t = btn.getAttribute("data-del-fav-type");
        const g = btn.getAttribute("data-del-fav-tag");
        setFavorites(getFavorites().filter((item) => !(item.type === t && item.tag === g)));
        renderQuickAccessBoxes();
        updateFavButtonState();
      };
    });

    document.querySelectorAll("[data-del-hist-tag]").forEach((btn) => {
      btn.onclick = () => removeHistoryItem(btn.getAttribute("data-del-hist-type"), btn.getAttribute("data-del-hist-tag"));
    });
  }

  document.getElementById("clearFavBtn").onclick = () => {
    setFavorites([]);
    renderQuickAccessBoxes();
    updateFavButtonState();
    showToast("تم مسح المفضلة");
  };

  document.getElementById("clearHistBtn").onclick = () => {
    setHistory([]);
    renderQuickAccessBoxes();
    showToast("تم مسح سجل البحث");
  };

  function setSearchMode(mode) {
    state.mode = mode;
    document.getElementById("modePlayerBtn").classList.toggle("active", mode === "player");
    document.getElementById("modeClanBtn").classList.toggle("active", mode === "clan");
    document.getElementById("tagInput").placeholder =
      mode === "clan" ? "أدخل معرف الكلان مثل 2PP" : "أدخل معرف اللاعب مثل 2PP";
  }

  document.getElementById("modePlayerBtn").onclick = () => setSearchMode("player");
  document.getElementById("modeClanBtn").onclick = () => setSearchMode("clan");

  document.getElementById("searchForm").onsubmit = (e) => {
    e.preventDefault();
    const raw = cleanInputTag(document.getElementById("tagInput").value);
    if (!raw || raw.length < 3) {
      showToast("⚠️ أدخل معرفاً صحيحاً مكوناً من 3 أحرف على الأقل");
      return;
    }
    document.getElementById("tagInput").value = raw;
    if (state.mode === "clan") loadClanStandalone(raw);
    else loadAll(raw);
  };

  function updateUrl(paramsObj) {
    try {
      const u = new URL(window.location.href);
      u.search = "";
      for (const k in paramsObj) {
        if (paramsObj[k]) u.searchParams.set(k, paramsObj[k]);
      }
      window.history.replaceState({}, "", u.toString());
    } catch {}
  }

  /* ==========================================================================
   * 4) نافذة معاينة الصورة والمشاركة
   * ========================================================================== */
  function openImageModal(cv, meta) {
    const dataUrl = cv.toDataURL("image/png");
    document.getElementById("previewImg").src = dataUrl;
    document.getElementById("dlBtn").href = dataUrl;
    state.lastMeta = meta;
    cv.toBlob((blob) => {
      state.lastBlob = blob;
    }, "image/png");
    document.getElementById("sendChatBtn").style.display = state.cid && state.sig ? "inline-flex" : "none";
    document.getElementById("imgModal").classList.add("open");
  }

  document.getElementById("closeModalBtn").onclick = () => {
    document.getElementById("imgModal").classList.remove("open");
  };

  document.getElementById("sendChatBtn").onclick = async () => {
    if (!state.lastBlob) return;
    const btn = document.getElementById("sendChatBtn");
    btn.disabled = true;
    btn.textContent = "⏳ جاري الإرسال...";
    try {
      const fd = new FormData();
      fd.append("cid", state.cid);
      fd.append("sig", state.sig);
      fd.append("caption", state.lastMeta.caption || "");
      fd.append("copyUrl", state.lastMeta.copyUrl || "");
      fd.append("copyLabel", state.lastMeta.copyLabel || "");
      fd.append("oppCopyUrl", state.lastMeta.oppCopyUrl || "");
      fd.append("photo", state.lastBlob, "clash_royal_api.png");

      const res = await fetch(`${getWorkerBaseUrl()}/api/send-image`, { method: "POST", body: fd });
      const json = await res.json();
      showToast(json.ok ? "✅ تم إرسال الصورة للشات!" : "❌ فشل الإرسال");
      if (json.ok) document.getElementById("imgModal").classList.remove("open");
    } catch {
      showToast("❌ خطأ اتصال بالسيرفر");
    }
    btn.disabled = false;
    btn.textContent = "📤 إرسال للشات";
  };

  function shareCurrentUrl(title) {
    const shareUrl = window.location.href;
    if (navigator.share) {
      navigator.share({ title: `${title} — ${APP_CONFIG.APP_NAME}`, url: shareUrl }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl).then(() => showToast("✅ تم نسخ رابط الملف!"));
    }
  }

  /* ==========================================================================
   * 5) التحميل الكسول وعرض الأقسام
   * ========================================================================== */
  async function ensureTabData(tab) {
    const base = getWorkerBaseUrl();
    if (tab === "battles" && state.battles === null) {
      const r = await (await fetch(`${base}/api/mini/battles?tag=${encodeURIComponent(state.tag)}`)).json();
      state.battles = r.ok ? r.battles : [];
    } else if (tab === "chests" && state.chests === null) {
      const r = await (await fetch(`${base}/api/mini/chests?tag=${encodeURIComponent(state.tag)}`)).json();
      state.chests = r.ok ? r.items : [];
    } else if (tab === "clan" && state.clan === null && state.player?.clan?.tag) {
      const cTag = state.player.clan.tag.replace(/^#/, "");
      const r = await (await fetch(`${base}/api/mini/clan?tag=${encodeURIComponent(cTag)}`)).json();
      state.clan = r.ok ? r.clan : false;
    }
  }

  async function renderTab() {
    updateUrl({ tag: state.tag, tab: state.tab, cid: state.cid, sig: state.sig });
    document.querySelectorAll(".tab-pill").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-tab") === state.tab);
    });

    const root = document.getElementById("appRoot");
    if (!state.player) return;
    const p = state.player;

    if (
      (state.tab === "battles" && state.battles === null) ||
      (state.tab === "chests" && state.chests === null) ||
      (state.tab === "clan" && state.clan === null && p.clan)
    ) {
      root.innerHTML = '<div class="skeleton"></div>';
      await ensureTabData(state.tab);
    }

    /* ------------------ 1) التشكيلة الحالية ------------------ */
    if (state.tab === "deck") {
      const cu = copyLink(p.currentDeck, p.currentDeckSupportCards);
      root.innerHTML = `
        <section class="panel">
          <div class="panel-head">
            <div class="panel-title">🎴 التشكيلة الحالية</div>
            <span class="meta-pill">💧 متوسط الإكسير: ${avgElixir(p.currentDeck)}</span>
          </div>
          ${renderTiles(p.currentDeck, p.currentDeckSupportCards, false)}
          <div class="btn-row">
            <button type="button" class="cap-btn cap-primary" id="cpMain">📋 نسخ التشكيلة</button>
            <button type="button" class="cap-btn cap-ghost" id="imgMain">📸 حفظ كصورة</button>
          </div>
        </section>`;
      document.getElementById("cpMain").onclick = () => openExternalUrl(cu);
      document.getElementById("imgMain").onclick = () => generateDeckImage(p, openImageModal);
      return;
    }

    /* ------------------ 2) المعارك (لوحة نتيجة جميلة + صور متناسقة + نسخ أسفل كل تشكيلة) ------------------ */
    if (state.tab === "battles") {
      const list = state.battles || [];
      if (!list.length) {
        root.innerHTML = '<div class="panel">لا توجد معارك مسجلة مؤخراً.</div>';
        return;
      }

      let html = "";
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        const me = b.team?.[0] || {};
        const opp = b.opponent?.[0] || {};
        const mc = me.crowns || 0;
        const oc = opp.crowns || 0;
        const isWin = mc > oc;
        const isLoss = mc < oc;
        const cardStateClass = isWin ? "is-win" : isLoss ? "is-loss" : "is-draw";
        const resClass = isWin ? "res-win" : isLoss ? "res-loss" : "res-draw";
        const resText = isWin ? "🏆 انتصار" : isLoss ? "💔 هزيمة" : "🤝 تعادل";
        const trPill =
          typeof me.trophyChange === "number"
            ? `<span class="trophy-delta ${me.trophyChange >= 0 ? "pos" : "neg"}">${me.trophyChange > 0 ? "+" : ""}${me.trophyChange} 🏆</span>`
            : "";
        const timeStr = formatCrTimeAgo(b.battleTime);

        html += `
          <article class="battle-card ${cardStateClass}" id="btl-${i}">
            <div class="battle-scoreboard">
              <div class="scoreboard-meta">
                <span>🎮 ${esc(b.gameMode?.name || b.type)}</span>
                <span>معركة #${i + 1}${timeStr ? ` • ⏱ ${timeStr}` : ""}</span>
              </div>

              <div class="scoreboard-row">
                <div class="sb-player me">
                  <span class="sb-label">🔵 اللاعب</span>
                  <span class="sb-name me">${esc(me.name || p.name)}</span>
                </div>

                <div class="sb-center">
                  <span class="sb-verdict ${resClass}">${resText}</span>
                  <div class="sb-crowns">
                    <span>👑 ${mc}</span>
                    <span class="crown-sep">—</span>
                    <span>${oc} 👑</span>
                  </div>
                  ${trPill}
                </div>

                <div class="sb-player opp">
                  <span class="sb-label">الخصم 🔴</span>
                  <span class="sb-name opp">${esc(opp.name || "غير معروف")}</span>
                </div>
              </div>
            </div>

            <div class="battle-sides">
              <!-- تشكيلة اللاعب -->
              <div class="battle-side">
                <div>
                  <div class="side-head">
                    <span class="side-name-me">🔵 ${esc(me.name || p.name)}</span>
                    <span class="elixir-tag">💧 ${avgElixir(me.cards)}</span>
                  </div>
                  ${renderTiles(me.cards, me.supportCards, true)}
                </div>
                <div class="deck-footer-actions">
                  <button type="button" class="cap-btn cap-primary cap-sm" data-cm="${i}">📋 نسخ التشكيلة</button>
                </div>
              </div>

              <!-- تشكيلة الخصم -->
              <div class="battle-side">
                <div>
                  <div class="side-head">
                    <span class="side-name-opp">🔴 ${esc(opp.name || "الخصم")}</span>
                    <span class="elixir-tag">💧 ${avgElixir(opp.cards)}</span>
                  </div>
                  ${renderTiles(opp.cards, opp.supportCards, true)}
                </div>
                <div class="deck-footer-actions">
                  <button type="button" class="cap-btn cap-primary cap-sm" data-co="${i}">📋 نسخ التشكيلة</button>
                  ${opp.tag ? `<button type="button" class="cap-btn cap-ghost cap-sm" data-in="${esc(opp.tag)}">🔍 فحص الخصم</button>` : ""}
                </div>
              </div>
            </div>

            <div class="battle-bottom-bar">
              <button type="button" class="cap-btn cap-ghost cap-sm" data-im="${i}">📸 حفظ صورة المعركة</button>
            </div>
          </article>`;
      }

      root.innerHTML = html;

      root.querySelectorAll("[data-cm]").forEach((el) => {
        el.onclick = () => {
          const m = list[+el.getAttribute("data-cm")].team[0];
          openExternalUrl(copyLink(m.cards, m.supportCards));
        };
      });
      root.querySelectorAll("[data-co]").forEach((el) => {
        el.onclick = () => {
          const o = list[+el.getAttribute("data-co")].opponent[0];
          openExternalUrl(copyLink(o.cards, o.supportCards));
        };
      });
      root.querySelectorAll("[data-im]").forEach((el) => {
        el.onclick = () => generateBattleImage(p, list[+el.getAttribute("data-im")], openImageModal);
      });
      root.querySelectorAll("[data-in]").forEach((el) => {
        el.onclick = () => {
          const oppTag = el.getAttribute("data-in").replace(/^#/, "");
          setSearchMode("player");
          document.getElementById("tagInput").value = oppTag;
          state.tab = "deck";
          loadAll(oppTag);
        };
      });

      if (state.focusBattle >= 0) {
        const target = document.getElementById(`btl-${state.focusBattle}`);
        if (target) target.scrollIntoView({ behavior: "smooth" });
        state.focusBattle = -1;
      }
      return;
    }

    /* ------------------ 3) البطاقات (فرز كل مستوى في خانة مستقلة + العدد الكلي) ------------------ */
    if (state.tab === "cards") {
      const allCards = Array.isArray(p.cards) ? p.cards : [];
      const supportCards = Array.isArray(p.supportCards) ? p.supportCards : [];
      const evoCount = allCards.filter((c) => c.evolutionLevel > 0).length;
      const maxCount = allCards.filter((c) => realLvl(c) >= 15).length;

      const filtered =
        state.rarityFilter === "all"
          ? allCards
          : allCards.filter((c) => c.rarity === state.rarityFilter);

      const filters = [
        ["all", `الكل (${allCards.length})`],
        ["champion", "🟡 أبطال"],
        ["legendary", "🌈 أسطوري"],
        ["epic", "🟣 ممتاز"],
        ["rare", "🟠 نادر"],
        ["common", "⚪ شائع"],
      ];

      const levelGroups = new Map();
      for (const c of filtered) {
        const lvl = realLvl(c);
        if (!levelGroups.has(lvl)) levelGroups.set(lvl, []);
        levelGroups.get(lvl).push(c);
      }
      const sortedLevels = Array.from(levelGroups.keys()).sort((a, b) => b - a);

      let groupsHtml = "";
      for (const lvl of sortedLevels) {
        const listInLevel = levelGroups.get(lvl);
        groupsHtml += `
          <section class="level-group">
            <div class="level-group-head">
              <span class="level-badge">
                <span class="level-dot" style="background:${getLevelColor(lvl)};"></span>
                المستوى ${lvl}
              </span>
              <span class="level-count-pill">العدد: ${listInLevel.length} بطاقة</span>
            </div>
            <div class="collection-grid">
              ${listInLevel.map((c) => renderCardTile(c)).join("")}
            </div>
          </section>`;
      }

      if (!sortedLevels.length) {
        groupsHtml = '<div class="panel">لا توجد بطاقات ضمن هذا التصنيف.</div>';
      }

      let towerGroupHtml = "";
      if (state.rarityFilter === "all" && supportCards.length > 0) {
        towerGroupHtml = `
          <section class="level-group">
            <div class="level-group-head">
              <span class="level-badge">🏰 قوات البرج</span>
              <span class="level-count-pill">العدد: ${supportCards.length} بطاقة</span>
            </div>
            <div class="collection-grid">
              ${supportCards.map((c) => renderCardTile(c)).join("")}
            </div>
          </section>`;
      }

      root.innerHTML = `
        <section class="panel" style="margin-bottom:12px;">
          <div class="panel-head">
            <div class="panel-title">🃏 بطاقات اللاعب حسب المستوى</div>
            <span class="meta-pill">المعروض: ${filtered.length}</span>
          </div>
          <div class="cards-summary-bar">
            <div class="summary-tile total-highlight">
              <div class="summary-num">${allCards.length}</div>
              <div class="summary-lbl">العدد الكلي للبطاقات</div>
            </div>
            <div class="summary-tile">
              <div class="summary-num">${maxCount}</div>
              <div class="summary-lbl">مستوى 15 فأعلى</div>
            </div>
            <div class="summary-tile">
              <div class="summary-num">${evoCount}</div>
              <div class="summary-lbl">بطاقات مطوّرة ⚡</div>
            </div>
          </div>
          <div class="filter-row" style="margin-bottom:0;">
            ${filters
              .map(
                (f) =>
                  `<button type="button" class="filter-pill${state.rarityFilter === f[0] ? " active" : ""}" data-rf="${f[0]}">${f[1]}</button>`
              )
              .join("")}
          </div>
        </section>
        ${groupsHtml}
        ${towerGroupHtml}`;

      root.querySelectorAll("[data-rf]").forEach((el) => {
        el.onclick = () => {
          state.rarityFilter = el.getAttribute("data-rf");
          renderTab();
        };
      });
      return;
    }

    /* ------------------ 4) الإحصائيات المرتبة والمقسّمة ------------------ */
    if (state.tab === "stats") {
      const battleCount = p.battleCount || 0;
      const wins = p.wins || 0;
      const losses = p.losses || 0;
      const winRateNum = battleCount > 0 ? (wins / battleCount) * 100 : 0;
      const winRateStr = winRateNum.toFixed(1) + "%";
      const curPol = p.currentPathOfLegendSeasonResult;
      const bestPol = p.bestPathOfLegendSeasonResult;
      const yearsBadge = (p.badges || []).find((b) => b.name === "YearsPlayed");

      root.innerHTML = `
        <div class="stats-sections">
          <section class="stat-section-card full-span">
            <div class="stat-section-title">
              <span>⚔️ أداء المعارك والانتصارات</span>
              <span class="meta-pill">نسبة الفوز ${winRateStr}</span>
            </div>

            <div class="winrate-wrap">
              <div class="winrate-top">
                <span style="color:var(--green);">✅ الفوز: ${wins.toLocaleString()}</span>
                <span style="color:var(--red);">❌ الخسارة: ${losses.toLocaleString()}</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${Math.min(100, Math.max(0, winRateNum))}%"></div>
              </div>
            </div>

            <div class="stat-grid">
              <div class="stat-box"><div class="stat-k">🏆 الكؤوس الحالية</div><div class="stat-v">${Number(p.trophies || 0).toLocaleString()}</div></div>
              <div class="stat-box"><div class="stat-k">🥇 أعلى كؤوس</div><div class="stat-v">${Number(p.bestTrophies || 0).toLocaleString()}</div></div>
              <div class="stat-box"><div class="stat-k">⚔️ إجمالي المعارك</div><div class="stat-v">${battleCount.toLocaleString()}</div></div>
              <div class="stat-box"><div class="stat-k">👑 انتصارات 3 تيجان</div><div class="stat-v">${Number(p.threeCrownWins || 0).toLocaleString()}</div></div>
              <div class="stat-box"><div class="stat-k">🎯 أقصى فوز تحديات</div><div class="stat-v">${Number(p.challengeMaxWins || 0).toLocaleString()}</div></div>
              <div class="stat-box"><div class="stat-k">🃏 بطاقات التحديات</div><div class="stat-v">${Number(p.challengeCardsWon || 0).toLocaleString()}</div></div>
            </div>
          </section>

          <section class="stat-section-card">
            <div class="stat-section-title"><span>🟣 التصنيف ومسار الأساطير</span></div>
            <div class="stat-grid" style="grid-template-columns:1fr 1fr;">
              <div class="stat-box"><div class="stat-k">🏟 الساحة الحالية</div><div class="stat-v" style="font-size:13.5px;">${esc(p.arena?.name || "—")}</div></div>
              <div class="stat-box"><div class="stat-k">⭐ مستوى الملك</div><div class="stat-v">${p.expLevel || 0}</div></div>
              <div class="stat-box"><div class="stat-k">🟣 الدوري الحالي</div><div class="stat-v" style="font-size:13px;">${curPol ? esc(translateLeague(curPol.leagueNumber)) : "غير مصنف"}</div></div>
              <div class="stat-box"><div class="stat-k">🏅 أفضل دوري</div><div class="stat-v" style="font-size:13px;">${bestPol ? esc(translateLeague(bestPol.leagueNumber)) : "—"}</div></div>
            </div>
          </section>

          <section class="stat-section-card">
            <div class="stat-section-title"><span>🎁 النشاط والمجموعة</span></div>
            <div class="stat-grid" style="grid-template-columns:1fr 1fr;">
              <div class="stat-box"><div class="stat-k">🎁 تبرعات الأسبوع</div><div class="stat-v">${Number(p.donations || 0).toLocaleString()}</div></div>
              <div class="stat-box"><div class="stat-k">📦 إجمالي التبرعات</div><div class="stat-v">${Number(p.totalDonations || 0).toLocaleString()}</div></div>
              <div class="stat-box"><div class="stat-k">✨ نقاط النجوم</div><div class="stat-v">${Number(p.starPoints || 0).toLocaleString()}</div></div>
              <div class="stat-box"><div class="stat-k">📅 عمر الحساب</div><div class="stat-v">${yearsBadge ? `${yearsBadge.level} سنة` : "—"}</div></div>
              <div class="stat-box"><div class="stat-k">🃏 البطاقات المملوكة</div><div class="stat-v">${(p.cards || []).length}</div></div>
              <div class="stat-box"><div class="stat-k">🏅 عدد الأوسمة</div><div class="stat-v">${(p.badges || []).length}</div></div>
            </div>
          </section>
        </div>`;
      return;
    }

    /* ------------------ 5) الصناديق القادمة ------------------ */
    if (state.tab === "chests") {
      const chs = state.chests || [];
      let chHtml = `
        <section class="panel">
          <div class="panel-head">
            <div class="panel-title">📦 الصناديق القادمة</div>
            <span class="meta-pill">${chs.length} صندوق</span>
          </div>
          <div class="chest-grid">`;
      for (const ch of chs) {
        const isSpecial = ch.name !== "Silver Chest" && ch.name !== "Golden Chest";
        chHtml += `
          <div class="chest-card${isSpecial ? " special" : ""}">
            <div style="font-size:28px;">${chestEmoji(ch.name)}</div>
            <div style="font-weight:900;color:var(--gold);margin-top:2px;">+${ch.index + 1}</div>
            <div style="font-size:11px;font-weight:700;color:var(--text-soft);">${esc(translateChestName(ch.name))}</div>
          </div>`;
      }
      root.innerHTML = `${chHtml}</div></section>`;
      return;
    }

    /* ------------------ 6) الأوسمة ------------------ */
    if (state.tab === "badges") {
      const bgs = (p.badges || []).slice().sort((a, b) => (b.level || 0) - (a.level || 0));
      root.innerHTML = `
        <section class="panel">
          <div class="panel-head">
            <div class="panel-title">🏅 الأوسمة</div>
            <span class="meta-pill">${bgs.length} وسام</span>
          </div>
          <div class="badge-grid">
            ${bgs
              .map((bg) => {
                const ic = bg.iconUrls?.large;
                return `
                  <div class="badge-tile">
                    ${ic ? `<img loading="lazy" src="${esc(ic)}" alt="${esc(bg.name)}" />` : "🏅"}
                    <div class="card-name">${esc(bg.name)}</div>
                    <div style="font-size:11px;font-weight:800;color:var(--gold);margin-top:2px;">Lv ${bg.level || 0}</div>
                  </div>`;
              })
              .join("")}
          </div>
        </section>`;
      return;
    }

    /* ------------------ 7) الكلان ------------------ */
    if (state.tab === "clan") {
      if (!state.clan) {
        root.innerHTML = '<div class="panel">اللاعب غير منضم لكلان حالياً.</div>';
        return;
      }
      renderClanPanel(state.clan);
    }
  }

  function renderClanPanel(c) {
    const root = document.getElementById("appRoot");
    root.innerHTML = `
      <section class="panel">
        <div class="panel-head">
          <div class="panel-title">🛡 ${esc(c.name)} <span class="player-tag-badge">${esc(c.tag)}</span></div>
          <span class="meta-pill">👥 ${c.members || 0}/50</span>
        </div>
        <div class="stat-grid" style="margin-bottom:14px;">
          <div class="stat-box"><div class="stat-k">🏆 نقاط الكلان</div><div class="stat-v">${Number(c.clanScore || 0).toLocaleString()}</div></div>
          <div class="stat-box"><div class="stat-k">⚔️ كؤوس الحرب</div><div class="stat-v">${Number(c.clanWarTrophies || 0).toLocaleString()}</div></div>
          <div class="stat-box"><div class="stat-k">🎁 تبرعات الأسبوع</div><div class="stat-v">${Number(c.donationsPerWeek || 0).toLocaleString()}</div></div>
        </div>
        <div>
          ${(c.memberList || [])
            .map(
              (m) => `
              <div class="member-row" data-mt="${esc(m.tag)}">
                <span><b>${m.clanRank}. ${esc(m.name)}</b> <small style="color:var(--muted);">(${esc(translateRole(m.role))})</small></span>
                <span style="color:var(--gold);font-weight:900;">🏆 ${(m.trophies || 0).toLocaleString()}</span>
              </div>`
            )
            .join("")}
        </div>
      </section>`;

    root.querySelectorAll("[data-mt]").forEach((el) => {
      el.onclick = () => {
        const mTag = el.getAttribute("data-mt").replace(/^#/, "");
        setSearchMode("player");
        document.getElementById("tagInput").value = mTag;
        state.tab = "deck";
        loadAll(mTag);
      };
    });
  }

  /* ==========================================================================
   * 6) جلب بيانات اللاعب والكلان
   * ========================================================================== */
  async function loadClanStandalone(clanTag, forceRefresh = false) {
    state.mode = "clan";
    state.tag = clanTag.replace(/^#/, "").toUpperCase();
    state.player = null;
    document.getElementById("tabsBar").style.display = "none";
    document.getElementById("profileHeader").innerHTML = "";
    document.getElementById("appRoot").innerHTML = '<div class="skeleton"></div>';
    updateUrl({ clan: state.tag });

    try {
      const base = getWorkerBaseUrl();
      const url = `${base}/api/mini/clan?tag=${encodeURIComponent(state.tag)}${forceRefresh ? "&refresh=1" : ""}`;
      const res = await (await fetch(url)).json();
      if (!res.ok) {
        document.getElementById("appRoot").innerHTML = `<div class="panel">❌ ${esc(res.error || "تعذر تحميل بيانات الكلان")}</div>`;
        return;
      }
      const c = res.clan;
      saveHistoryItem("clan", state.tag, c.name);

      document.getElementById("profileHeader").innerHTML = `
        <div class="profile-card">
          <div>
            <div class="player-name">🛡 ${esc(c.name)} <span class="player-tag-badge">${esc(c.tag)}</span></div>
            <div class="player-sub">${c.members || 0}/50 عضو • الحد المطلوب: 🏆 ${Number(c.requiredTrophies || 0).toLocaleString()}</div>
          </div>
          <div class="profile-actions">
            <button type="button" class="icon-pill" id="favProfileBtn">☆ إضافة للمفضلة</button>
            <button type="button" class="icon-pill" id="shareProfileBtn">🔗 مشاركة</button>
            <button type="button" class="icon-pill" id="refreshBtn">🔄 تحديث</button>
          </div>
        </div>`;

      updateFavButtonState();
      document.getElementById("favProfileBtn").onclick = () => toggleFav("clan", state.tag, c.name);
      document.getElementById("shareProfileBtn").onclick = () => shareCurrentUrl(c.name);
      document.getElementById("refreshBtn").onclick = () => loadClanStandalone(state.tag, true);
      renderClanPanel(c);
    } catch {
      document.getElementById("appRoot").innerHTML =
        '<div class="panel">⚠️ تعذر الاتصال بالسيرفر حالياً، تأكد من الاتصال بالإنترنت.</div>';
    }
  }

  async function loadAll(tag, forceRefresh = false) {
    state.mode = "player";
    state.tag = tag.replace(/^#/, "").toUpperCase();
    state.player = null;
    state.battles = null;
    state.chests = null;
    state.clan = null;
    document.getElementById("appRoot").innerHTML = '<div class="skeleton"></div>';

    try {
      const base = getWorkerBaseUrl();
      const qRefresh = forceRefresh ? "&refresh=1" : "";
      const reqs = [
        fetch(`${base}/api/mini/player?tag=${encodeURIComponent(state.tag)}${qRefresh}`).then((r) => r.json()),
      ];
      if (state.tab === "battles") {
        reqs.push(fetch(`${base}/api/mini/battles?tag=${encodeURIComponent(state.tag)}${qRefresh}`).then((r) => r.json()));
      } else if (state.tab === "chests") {
        reqs.push(fetch(`${base}/api/mini/chests?tag=${encodeURIComponent(state.tag)}${qRefresh}`).then((r) => r.json()));
      }

      const res = await Promise.all(reqs);
      if (!res[0].ok) {
        document.getElementById("tabsBar").style.display = "none";
        document.getElementById("profileHeader").innerHTML = "";
        document.getElementById("appRoot").innerHTML = `<div class="panel">❌ ${esc(res[0].error || "تعذر التحميل")}</div>`;
        return;
      }

      state.player = res[0].player;
      if (state.tab === "battles" && res[1]?.ok) state.battles = res[1].battles;
      if (state.tab === "chests" && res[1]?.ok) state.chests = res[1].items;

      const p = state.player;
      saveHistoryItem("player", state.tag, p.name);

      document.getElementById("profileHeader").innerHTML = `
        <div class="profile-card">
          <div>
            <div class="player-name">${esc(p.name)} <span class="player-tag-badge">${esc(p.tag)}</span></div>
            <div class="player-sub">⭐ المستوى ${p.expLevel || 0} • 🏟 ${esc(p.arena?.name || "—")}${p.clan ? ` • 🛡 ${esc(p.clan.name)}` : ""}</div>
          </div>
          <div class="profile-actions">
            <span class="trophies-pill">🏆 ${Number(p.trophies || 0).toLocaleString()}</span>
            <button type="button" class="icon-pill" id="favProfileBtn">☆ إضافة للمفضلة</button>
            <button type="button" class="icon-pill" id="shareProfileBtn">🔗 مشاركة</button>
            <button type="button" class="icon-pill" id="refreshBtn">🔄 تحديث</button>
          </div>
        </div>`;

      updateFavButtonState();
      document.getElementById("favProfileBtn").onclick = () => toggleFav("player", state.tag, p.name);
      document.getElementById("shareProfileBtn").onclick = () => shareCurrentUrl(p.name);
      document.getElementById("refreshBtn").onclick = () => {
        showToast("🔄 جاري جلب أحدث البيانات...");
        loadAll(state.tag, true);
      };

      document.getElementById("tabsBar").style.display = "flex";
      renderTab();
    } catch {
      document.getElementById("appRoot").innerHTML =
        '<div class="panel">⚠️ تعذر الاتصال بالسيرفر حالياً، تأكد من الاتصال بالإنترنت.</div>';
    }
  }

  function renderWelcomeScreen() {
    document.getElementById("tabsBar").style.display = "none";
    document.getElementById("profileHeader").innerHTML = "";
    document.getElementById("appRoot").innerHTML = `
      <section class="panel welcome-box">
        <img class="welcome-logo" src="${esc(APP_CONFIG.LOGO_URL)}" alt="Clash Royal API Logo" />
        <h2>مرحباً بك في ${esc(APP_CONFIG.APP_NAME)}</h2>
        <p>اختر <b>بحث عن لاعب</b> أو <b>بحث عن كلان</b> بالأعلى وأدخل المعرف لاستعراض التشكيلات ونسخها مباشرة للعبة، ومشاهدة المعارك وفرز البطاقات حسب المستوى والإحصائيات المفصّلة.</p>
        <div class="sample-tags">
          <button type="button" class="cap-btn cap-ghost" data-sample="2PP">تجربة لاعب #2PP</button>
          <button type="button" class="cap-btn cap-ghost" data-sample="9U82JJ0Y">تجربة لاعب محترف</button>
        </div>
      </section>`;

    document.querySelectorAll("[data-sample]").forEach((b) => {
      b.onclick = () => {
        const s = b.getAttribute("data-sample");
        setSearchMode("player");
        document.getElementById("tagInput").value = s;
        loadAll(s);
      };
    });
  }

  document.querySelectorAll(".tab-pill").forEach((b) => {
    b.onclick = () => {
      state.tab = b.getAttribute("data-tab");
      renderTab();
    };
  });

  // التهيئة الأولية
  renderQuickAccessBoxes();
  if (state.tag) {
    setSearchMode(state.mode);
    document.getElementById("tagInput").value = state.tag;
    if (state.mode === "clan") loadClanStandalone(state.tag);
    else loadAll(state.tag);
  } else {
    const favs = getFavorites();
    if (favs.length > 0 && favs[0].tag) {
      openSavedEntry(favs[0].type, favs[0].tag);
    } else {
      renderWelcomeScreen();
    }
  }
})();
