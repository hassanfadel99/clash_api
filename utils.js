/* ============================================================================
 * Clash Royal API v3 — Helper Utilities (utils.js)
 * ============================================================================ */

function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.style.display = "block";
  setTimeout(() => {
    el.style.display = "none";
  }, 2400);
}

function esc(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function cleanInputTag(raw) {
  return String(raw || "")
    .replace(/^#/, "")
    .replace(/\s+/g, "")
    .toUpperCase()
    .replace(/O/g, "0");
}

function realLvl(card) {
  const offsets = { common: 0, rare: 2, epic: 5, legendary: 8, champion: 10 };
  if (card && card.rarity && offsets[card.rarity] !== undefined) {
    return (card.level || 1) + offsets[card.rarity];
  }
  return (card?.level || 1) + (14 - (card?.maxLevel || 14));
}

function avgElixir(cards) {
  const valid = (cards || []).filter((c) => typeof c.elixirCost === "number");
  if (!valid.length) return "—";
  const sum = valid.reduce((acc, c) => acc + c.elixirCost, 0);
  return (sum / valid.length).toFixed(1);
}

function copyLink(cards, supportCards) {
  const ids = (cards || []).map((c) => c.id).filter(Boolean);
  if (!ids.length) return "#";
  const tt = supportCards && supportCards[0] && supportCards[0].id ? supportCards[0].id : 159000000;
  return `${getWorkerBaseUrl()}/copy?deck=${ids.join(";")}&tt=${tt}`;
}

function cardImg(card) {
  if (!card || !card.iconUrls) return "";
  return card.evolutionLevel && card.iconUrls.evolutionMedium
    ? card.iconUrls.evolutionMedium
    : card.iconUrls.medium || "";
}

function openExternalUrl(url) {
  if (window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.openLink) {
    window.Telegram.WebApp.openLink(url);
  } else {
    window.location.href = url;
  }
}

function chestEmoji(name) {
  const n = (name || "").toLowerCase();
  if (n.includes("mega")) return "⚡";
  if (n.includes("legendary")) return "🌈";
  if (n.includes("royal")) return "👑";
  if (n.includes("magical")) return "🔮";
  if (n.includes("epic")) return "🟣";
  if (n.includes("giant")) return "🟠";
  if (n.includes("crate")) return "💰";
  if (n.includes("golden")) return "🟨";
  if (n.includes("silver")) return "⬜";
  return "📦";
}

function translateChestName(name = "") {
  const map = {
    "Silver Chest": "صندوق فضي",
    "Golden Chest": "صندوق ذهبي",
    "Giant Chest": "صندوق عملاق",
    "Magical Chest": "صندوق سحري",
    "Epic Chest": "صندوق ممتاز",
    "Legendary Chest": "صندوق أسطوري",
    "Mega Lightning Chest": "برق خارق",
    "Royal Wild Chest": "ملكي بري",
    "Gold Crate": "قفص ذهب",
    "Plentiful Gold Crate": "ذهب وفير",
    "Overflowing Gold Crate": "ذهب فائض",
    "Tower Troop Chest": "قوات البرج",
  };
  return map[name] || name.replace(" Chest", "");
}

function translateLeague(num) {
  const map = {
    1: "الدوري 1 (المتحدي 1)",
    2: "الدوري 2 (المتحدي 2)",
    3: "الدوري 3 (المتحدي 3)",
    4: "الدوري 4 (الأستاذ 1)",
    5: "الدوري 5 (الأستاذ 2)",
    6: "الدوري 6 (الأستاذ 3)",
    7: "الدوري 7 (البطل)",
    8: "الدوري 8 (البطل الكبير)",
    9: "الدوري 9 (البطل الملكي)",
    10: "الدوري 10 (البطل المطلق 👑)",
  };
  return map[num] || `الدوري ${num ?? "—"}`;
}

function translateRole(role) {
  const map = {
    leader: "القائد",
    coLeader: "قائد مساعد",
    elder: "كبير",
    member: "عضو",
  };
  return map[role] || role || "عضو";
}

function formatCrTimeAgo(crTime) {
  if (!crTime || crTime.length < 15) return "";
  const iso = `${crTime.slice(0, 4)}-${crTime.slice(4, 6)}-${crTime.slice(6, 8)}T${crTime.slice(9, 11)}:${crTime.slice(11, 13)}:${crTime.slice(13, 15)}Z`;
  const ms = Date.now() - Date.parse(iso);
  if (Number.isNaN(ms) || ms < 0) return "الآن";
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return "الآن";
  if (mins < 60) return `منذ ${mins} د`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `منذ ${hours} س`;
  return `منذ ${Math.floor(hours / 24)} يوم`;
}

function getLevelColor(lvl) {
  if (lvl >= 15) return "#9333ea";
  if (lvl === 14) return "#f59e0b";
  if (lvl === 13) return "#2563eb";
  if (lvl === 12) return "#0891b2";
  if (lvl === 11) return "#16a34a";
  return "#64748b";
}

function renderCardTile(c) {
  return `
    <div class="${c.evolutionLevel ? "card-tile evo" : "card-tile"}">
      ${c.elixirCost !== undefined ? `<span class="card-elixir">${c.elixirCost}</span>` : ""}
      <img loading="lazy" src="${esc(cardImg(c))}" alt="${esc(c.name)}" />
      <span class="card-lvl">Lv ${realLvl(c)}${c.evolutionLevel ? "⚡" : ""}</span>
      <div class="card-name">${esc(c.name)}</div>
    </div>`;
}

function renderTiles(cards, supportCards, compact = false) {
  const gridClass = compact ? "deck-grid compact" : "deck-grid";
  let html = `<div class="${gridClass}">`;
  for (const c of cards || []) {
    html += renderCardTile(c);
  }
  html += "</div>";

  if (supportCards && supportCards.length) {
    const tower = supportCards[0];
    html += `
      <div style="text-align:center;">
        <div class="tower-strip">
          <img src="${esc(cardImg(tower))}" alt="${esc(tower.name)}" />
          <span>🏰 <b>${esc(tower.name)}</b> — Lv ${realLvl(tower)}</span>
        </div>
      </div>`;
  }
  return html;
}
