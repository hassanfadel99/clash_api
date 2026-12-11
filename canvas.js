/* ============================================================================
 * Clash Royal API v3 — Canvas PNG Generator (canvas.js)
 * تحفظ الصور بأبعادها الطبيعية (بدون أي ضغط أو مطّ) مع تصغير متناسب داخل الإطار
 * ============================================================================ */

function loadProxiedCardImg(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = `${getWorkerBaseUrl()}/img?url=${encodeURIComponent(url)}`;
  });
}

/**
 * رسم مستطيل بحواف دائرية
 */
function fillRoundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * رسم الصورة بتناسب طبيعي 100% (Object-Fit: Contain)
 * إذا كانت الصورة أكبر من المربع يتم تصغيرها بنسبتها الأصلية بدون أي ضغط أو تشويه
 */
function drawImageContain(ctx, img, boxX, boxY, boxW, boxH) {
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (!natW || !natH) return;

  const scale = Math.min(boxW / natW, boxH / natH);
  const drawW = Math.round(natW * scale);
  const drawH = Math.round(natH * scale);
  const offsetX = Math.round(boxX + (boxW - drawW) / 2);
  const offsetY = Math.round(boxY + (boxH - drawH) / 2);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
}

async function drawDeckGridOnCanvas(ctx, cards, y0, title, titleColor, isDark) {
  // شريط عنوان التشكيلة
  ctx.fillStyle = titleColor;
  ctx.font = "bold 25px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(title, 956, y0);

  const slice = (cards || []).slice(0, 8);
  const imgs = await Promise.all(
    slice.map((c) => {
      const u = cardImg(c);
      return u ? loadProxiedCardImg(u) : null;
    })
  );

  const cw = 216;
  const ch = 250;
  const gx = 18;
  const gy = 18;
  const bx = 41;
  const by = y0 + 22;

  for (let i = 0; i < slice.length; i++) {
    const c = slice[i];
    const x = bx + (i % 4) * (cw + gx);
    const y = by + Math.floor(i / 4) * (ch + gy);

    // خلفية مربع البطاقة
    fillRoundRect(ctx, x, y, cw, ch, 18);
    ctx.fillStyle = isDark ? "#182440" : "#ffffff";
    ctx.fill();
    ctx.strokeStyle = c.evolutionLevel ? "#9333ea" : isDark ? "#2f446b" : "#cbd5e1";
    ctx.lineWidth = c.evolutionLevel ? 3 : 1.5;
    ctx.stroke();

    // رسم صورة البطاقة بتصغير متناسب داخل مساحة مخصصة (بدون ضغط)
    if (imgs[i]) {
      drawImageContain(ctx, imgs[i], x + 14, y + 12, cw - 28, 178);
    }

    // شارة الإكسير في الزاوية العليا اليمنى
    if (typeof c.elixirCost === "number") {
      ctx.beginPath();
      ctx.arc(x + cw - 24, y + 24, 16, 0, Math.PI * 2);
      ctx.fillStyle = "#9333ea";
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 15px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(c.elixirCost), x + cw - 24, y + 29);
    }

    // شارة المستوى
    fillRoundRect(ctx, x + 12, y + 196, 86, 32, 16);
    ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
    ctx.fill();
    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 16px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`Lv ${realLvl(c)}${c.evolutionLevel ? "⚡" : ""}`, x + 55, y + 217);

    // اسم البطاقة بجانب المستوى
    ctx.fillStyle = isDark ? "#cbd5e1" : "#334155";
    ctx.font = "600 13px system-ui, sans-serif";
    ctx.textAlign = "right";
    const shortName = String(c.name || "").slice(0, 14);
    ctx.fillText(shortName, x + cw - 12, y + 217);
  }

  return by + 2 * ch + gy;
}

function drawCanvasFooter(ctx, width, height, isDark) {
  ctx.fillStyle = isDark ? "#94a3b8" : "#64748b";
  ctx.font = "bold 18px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Clash Royal API  •  تطوير: حسن فاضل (@hh22f.f)", width / 2, height - 22);
}

async function generateDeckImage(player, onOpenModal) {
  showToast("⏳ جاري إنشاء صورة التشكيلة بدقة أصلية...");
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  const W = 1000;
  const H = 735;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");

  ctx.fillStyle = isDark ? "#0b1120" : "#f3f6fb";
  ctx.fillRect(0, 0, W, H);

  // بطاقة العنوان العلوية
  fillRoundRect(ctx, 40, 26, W - 80, 74, 20);
  ctx.fillStyle = isDark ? "#131c31" : "#ffffff";
  ctx.fill();
  ctx.strokeStyle = isDark ? "#263554" : "#e2e8f0";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = isDark ? "#fbbf24" : "#0f172a";
  ctx.font = "bold 30px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(`${player.name}  (${player.tag})`, W - 64, 73);

  ctx.fillStyle = isDark ? "#38bdf8" : "#2563eb";
  ctx.font = "bold 22px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`🏆 ${Number(player.trophies || 0).toLocaleString()}`, 64, 71);

  await drawDeckGridOnCanvas(
    ctx,
    player.currentDeck,
    144,
    `🎴 التشكيلة الحالية  |  💧 متوسط الإكسير: ${avgElixir(player.currentDeck)}`,
    isDark ? "#38bdf8" : "#2563eb",
    isDark
  );

  drawCanvasFooter(ctx, W, H, isDark);

  onOpenModal(cv, {
    caption: `🎴 <b>التشكيلة الحالية — ${esc(player.name)}</b>`,
    copyUrl: copyLink(player.currentDeck, player.currentDeckSupportCards),
    copyLabel: "📋 نسخ التشكيلة",
    oppCopyUrl: "",
  });
}

async function generateBattleImage(player, battle, onOpenModal) {
  showToast("⏳ جاري إنشاء صورة المعركة بدقة أصلية...");
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  const me = battle.team?.[0] || {};
  const opp = battle.opponent?.[0] || {};
  const mc = me.crowns || 0;
  const oc = opp.crowns || 0;
  const isWin = mc > oc;
  const isLoss = mc < oc;

  const W = 1000;
  const H = 1430;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");

  ctx.fillStyle = isDark ? "#0b1120" : "#f3f6fb";
  ctx.fillRect(0, 0, W, H);

  // لوحة النتيجة العلوية بشكل احترافي وجميل
  fillRoundRect(ctx, 40, 26, W - 80, 150, 24);
  ctx.fillStyle = isDark ? "#131c31" : "#ffffff";
  ctx.fill();
  ctx.strokeStyle = isWin ? "#16a34a" : isLoss ? "#dc2626" : "#64748b";
  ctx.lineWidth = 3;
  ctx.stroke();

  // شارة الحالة (انتصار / هزيمة / تعادل)
  const statusText = isWin ? "🏆 انتصار" : isLoss ? "💔 هزيمة" : "🤝 تعادل";
  const statusBg = isWin
    ? isDark ? "rgba(34,197,94,0.2)" : "#dcfce7"
    : isLoss
    ? isDark ? "rgba(239,68,68,0.2)" : "#fee2e2"
    : isDark ? "#223050" : "#eef2f7";
  const statusColor = isWin ? (isDark ? "#4ade80" : "#15803d") : isLoss ? (isDark ? "#f87171" : "#dc2626") : "#64748b";

  fillRoundRect(ctx, W / 2 - 90, 42, 180, 38, 19);
  ctx.fillStyle = statusBg;
  ctx.fill();
  ctx.fillStyle = statusColor;
  ctx.font = "bold 22px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(statusText, W / 2, 68);

  // النتيجة الكبيرة بالتيجان في المنتصف
  fillRoundRect(ctx, W / 2 - 115, 92, 230, 52, 26);
  ctx.fillStyle = isDark ? "#19243d" : "#f8fafc";
  ctx.fill();
  ctx.strokeStyle = isDark ? "#364970" : "#cbd5e1";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = isDark ? "#f8fafc" : "#0f172a";
  ctx.font = "bold 32px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`👑 ${mc}   —   ${oc} 👑`, W / 2, 129);

  // اسم اللاعب يميناً واسم الخصم يساراً
  ctx.fillStyle = isDark ? "#38bdf8" : "#2563eb";
  ctx.font = "bold 24px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(String(me.name || player.name).slice(0, 18), W - 70, 118);

  ctx.fillStyle = isDark ? "#94a3b8" : "#64748b";
  ctx.font = "600 16px system-ui, sans-serif";
  ctx.fillText("اللاعب", W - 70, 144);

  ctx.fillStyle = isDark ? "#f87171" : "#dc2626";
  ctx.font = "bold 24px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(String(opp.name || "الخصم").slice(0, 18), 70, 118);

  ctx.fillStyle = isDark ? "#94a3b8" : "#64748b";
  ctx.font = "600 16px system-ui, sans-serif";
  ctx.fillText("الخصم", 70, 144);

  // سطر نوع المعركة وتغيير الكؤوس
  const modeName = battle.gameMode?.name || battle.type || "معركة";
  const trDiff =
    typeof me.trophyChange === "number"
      ? `  •  ${me.trophyChange > 0 ? "+" : ""}${me.trophyChange} 🏆`
      : "";
  ctx.fillStyle = isDark ? "#94a3b8" : "#64748b";
  ctx.font = "bold 17px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${modeName}${trDiff}`, W / 2, 168);

  // شبكة بطاقات اللاعب (بدون ضغط)
  const nextY = await drawDeckGridOnCanvas(
    ctx,
    me.cards,
    224,
    `🔵 تشكيلة ${me.name || player.name}  |  💧 ${avgElixir(me.cards)}`,
    isDark ? "#38bdf8" : "#2563eb",
    isDark
  );

  // شبكة بطاقات الخصم (بدون ضغط)
  await drawDeckGridOnCanvas(
    ctx,
    opp.cards,
    nextY + 56,
    `🔴 تشكيلة الخصم: ${opp.name || "غير معروف"}  |  💧 ${avgElixir(opp.cards)}`,
    isDark ? "#f87171" : "#dc2626",
    isDark
  );

  drawCanvasFooter(ctx, W, H, isDark);

  const verdictLabel = isWin ? `🏆 انتصار ${mc} - ${oc}` : isLoss ? `💔 هزيمة ${mc} - ${oc}` : `🤝 تعادل ${mc} - ${oc}`;
  onOpenModal(cv, {
    caption: `⚔️ <b>${verdictLabel}</b> — ${esc(me.name || player.name)} ضد ${esc(opp.name || "الخصم")}`,
    copyUrl: copyLink(me.cards, me.supportCards),
    copyLabel: "📋 نسخ التشكيلة",
    oppCopyUrl: copyLink(opp.cards, opp.supportCards),
  });
}
