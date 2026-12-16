const GOAL_PRESETS = PET_CONFIG.goalPresets;
let selectedGrave = null;
let inspectedResidentId = null;
let petModeActive = false;

(PET_CONFIG.legacyKeys || []).forEach((k) => localStorage.removeItem(k));

function roundXp(val) {
  return Math.round(Math.max(0, val) * 10) / 10;
}

function getTodayKey() {
  return new Date().toISOString().slice(0, 10);
}

function getStageMeta(stage) {
  const idx = Math.max(0, Math.min(PET_CONFIG.growthStages.length - 1, Number(stage) || 0));
  return PET_CONFIG.growthStages[idx];
}

function getDisplayEmoji(r) {
  if (r.isGrave) return PET_CONFIG.graveIcon;
  const stageIdx = Math.max(0, Math.min(3, Number(r.stage ?? 3)));
  if (Array.isArray(r.stageEmojis) && r.stageEmojis[stageIdx]) {
    return r.stageEmojis[stageIdx];
  }
  if (stageIdx === 0 && r.babyEmoji) return r.babyEmoji;
  return r.emoji;
}

function getAverageNeed(r) {
  return (r.hunger + r.water + r.play + r.affection) / 4;
}

function makeResident(item, x, y, year, quarter, parentIds = []) {
  const initialStage = typeof item.stage === "number" ? item.stage : 3;
  return {
    id: `${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    speciesId: item.speciesId || item.id,
    name: item.name,
    emoji: item.emoji,
    babyEmoji: item.babyEmoji || item.emoji,
    stageEmojis: item.stageEmojis || null,
    sex: item.sex || "F",
    stage: initialStage,
    parentIds,
    bornYear: year,
    bornQuarter: quarter,
    adoptedQuarter: quarter,
    passedQuarter: null,
    x,
    y,
    vx: 1.1,
    vy: 0,
    targetX: 180,
    hunger: 75,
    water: 75,
    play: 75,
    affection: 75,
    strikes: 0,
    isGrave: false,
    actionTimer: 0,
    bobPhase: 0,
    bubbleText: "",
    bubbleTimer: 0,
  };
}

function createInitialState(year = 2027) {
  return {
    year,
    quarter: "Q1",
    world: "domestic",
    worldByYear: {},
    adoptedByYearWorldQuarter: {},
    giftUsageByDate: {},
    quarterXp: 0,
    carePenaltyTotal: 0,
    dailyLog: {},
    weeks: [],
    foodLevel: 80,
    waterLevel: 80,
    ballOut: true,
    residentsByWorld: {
      domestic: [],
      aquarium: [],
      village: [],
      fantasy: [],
    },
    relationships: {},
  };
}

let game = JSON.parse(localStorage.getItem(PET_CONFIG.storageKey) || "null") || createInitialState();
if (!game.residentsByWorld) {
  game.residentsByWorld = { domestic: [], aquarium: [], village: [], fantasy: [] };
}
if (!game.worldByYear) game.worldByYear = {};
if (!game.adoptedByYearWorldQuarter) game.adoptedByYearWorldQuarter = {};
if (!game.giftUsageByDate) game.giftUsageByDate = {};
if (!game.relationships) game.relationships = {};

function getCurrentResidents() {
  if (!Array.isArray(game.residentsByWorld[game.world])) {
    game.residentsByWorld[game.world] = [];
  }
  return game.residentsByWorld[game.world];
}

function saveGame() {
  localStorage.setItem(PET_CONFIG.storageKey, JSON.stringify(game));
}

function isUnlocked() {
  const bypass = document.getElementById("override-date-lock")?.checked;
  return Boolean(bypass) || new Date() > PET_CONFIG.activeAfter;
}

function isFreeWorldSwitch() {
  return Boolean(document.getElementById("free-world-switch")?.checked);
}

function isFreeQuarterSwitch() {
  return Boolean(document.getElementById("free-quarter-switch")?.checked);
}

function needsYearWorldChoice() {
  return !game.worldByYear[String(game.year)];
}

function hideAllPanels() {
  closeGravePanel();
  document.getElementById("adopt-panel").classList.remove("open");
  document.getElementById("family-panel").classList.remove("open");
  document.getElementById("test-panel").classList.remove("open");
}

function hasZeroStrikesInWorld(list) {
  return (list || []).every((r) => (r.strikes || 0) === 0);
}

function isDoingReallyWell(list) {
  const { avg } = getDailyStats();
  return avg !== null && avg >= PET_CONFIG.highPerformanceThreshold && hasZeroStrikesInWorld(list);
}

function pairKey(aId, bId) {
  return [aId, bId].sort().join("|");
}

function getAffinity(aId, bId) {
  const key = pairKey(aId, bId);
  return typeof game.relationships[key] === "number" ? game.relationships[key] : 20;
}

function adjustAffinity(aId, bId, delta) {
  const key = pairKey(aId, bId);
  const current = getAffinity(aId, bId);
  game.relationships[key] = Math.max(-50, Math.min(100, current + delta));
}

function findOppositeSexSameSpeciesPair(residents) {
  const alive = residents.filter((r) => !r.isGrave);
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i];
      const b = alive[j];
      if (a.sex !== b.sex && a.speciesId === b.speciesId) {
        return [a, b];
      }
    }
  }
  return null;
}

function shouldAutoBabyForPair(pair, list) {
  if (!pair || list.length >= PET_CONFIG.maxResidentsPerYear) return false;
  const [a, b] = pair;
  if (a.isGrave || b.isGrave) return false;
  const { avg } = getDailyStats();
  const affinity = getAffinity(a.id, b.id);
  const bothWellCared =
    getAverageNeed(a) >= PET_CONFIG.wellCaredNeedThreshold &&
    getAverageNeed(b) >= PET_CONFIG.wellCaredNeedThreshold;

  const highPerfTrigger = isDoingReallyWell(list);
  const strongBondTrigger =
    avg !== null &&
    avg >= PET_CONFIG.bondDailyThreshold &&
    hasZeroStrikesInWorld(list) &&
    affinity >= PET_CONFIG.bondAutoBabyThreshold &&
    bothWellCared;

  return highPerfTrigger || strongBondTrigger;
}

function createBabyInList(list, parentA, parentB, year, quarter) {
  if (!list || list.length >= PET_CONFIG.maxResidentsPerYear || !parentA || !parentB) return false;
  const babyTemplate = {
    id: `${parentA.speciesId}-baby`,
    speciesId: parentA.speciesId,
    name: `${parentA.name.split(" ")[0]} Jr.`,
    emoji: parentA.emoji,
    babyEmoji: parentA.babyEmoji || parentA.emoji,
    stageEmojis: parentA.stageEmojis || null,
    sex: Math.random() > 0.5 ? "F" : "M",
    stage: 0,
  };
  list.push(
    makeResident(babyTemplate, 85 + list.length * 42, 152, year, quarter, [parentA.id, parentB.id])
  );
  return true;
}

function processQuarterGrowthAndBabies() {
  Object.values(game.residentsByWorld).forEach((list) => {
    if (!Array.isArray(list)) return;
    const boost = isDoingReallyWell(list) ? 2 : 1;

    list.forEach((r) => {
      if (!r.isGrave && (r.stage ?? 3) < 3) {
        r.stage = Math.min(3, (r.stage ?? 0) + boost);
        setBubble(r, r.stage === 3 ? "🎓" : "🌱", 50);
      }
    });

    const pair = findOppositeSexSameSpeciesPair(list);
    if (shouldAutoBabyForPair(pair, list)) {
      const [a, b] = pair;
      if (createBabyInList(list, a, b, game.year, game.quarter)) {
        setBubble(a, "🍼♥", 65);
        setBubble(b, "🍼♥", 65);
      }
    }
  });
}

function renderYearWorldModal() {
  const modal = document.getElementById("year-world-modal");
  const title = document.getElementById("year-modal-title");
  const choicesEl = document.getElementById("year-world-choices");

  if (!needsYearWorldChoice()) {
    modal.classList.remove("open");
    return;
  }

  title.textContent = `Welcome to ${game.year} — Choose Your World`;
  choicesEl.innerHTML = Object.entries(PET_CONFIG.worlds)
    .map(
      ([key, cfg]) => `
      <button type="button" class="world-choice-btn" onclick="selectYearWorld('${key}')">
        <span>${cfg.icon}</span>
        <strong>${cfg.label}</strong>
      </button>`
    )
    .join("");
  modal.classList.add("open");
}

window.selectYearWorld = function (worldKey) {
  if (!PET_CONFIG.worlds[worldKey]) return;
  game.world = worldKey;
  game.worldByYear[String(game.year)] = worldKey;
  inspectedResidentId = null;
  saveGame();
  renderYearWorldModal();
  renderNeedsStrip();
  renderCarousel();
  renderAdoptPanel();
  renderFamilyPanel();
  document.getElementById("adopt-panel").classList.add("open");
};

function dailyXpFromPercent(pct) {
  if (pct === 100) return 3;
  if (pct >= 60) return 1;
  if (pct === 0) return -1;
  return 0;
}

function getDailyStats() {
  const vals = Object.values(game.dailyLog || {});
  const totalDailyXp = vals.reduce((sum, p) => sum + dailyXpFromPercent(p), 0);
  const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  return { totalDailyXp, avg };
}

function recalculateXp() {
  const weeklyXp = (game.weeks || []).reduce((sum, wk) => {
    const wkSum = (wk.completed || []).reduce((s, g) => s + (PET_CONFIG.xpByDifficulty[g.difficulty] || 0), 0);
    return sum + wkSum;
  }, 0);
  const { totalDailyXp } = getDailyStats();
  game.quarterXp = roundXp(weeklyXp + totalDailyXp - (game.carePenaltyTotal || 0));
}

function applyCareCheck() {
  let neglectedCount = 0;
  for (const r of getCurrentResidents()) {
    if (r.isGrave) continue;
    for (const key of ["hunger", "water", "play", "affection"]) {
      if (r[key] < PET_CONFIG.lowCareThreshold) {
        neglectedCount++;
      }
    }
  }
  const deduction = roundXp(neglectedCount * PET_CONFIG.carePenaltyPerNeed);
  game.carePenaltyTotal = roundXp((game.carePenaltyTotal || 0) + deduction);
  recalculateXp();
  saveGame();
  renderNeedsStrip();
  renderCarousel();
  return deduction;
}

function applyWeeklyResult(weekNumber, completedGoals) {
  const existingIdx = game.weeks.findIndex((w) => w.weekNumber === weekNumber);
  const entry = { weekNumber, completed: completedGoals };
  if (existingIdx >= 0) game.weeks[existingIdx] = entry;
  else game.weeks.push(entry);

  const hasMedOrHard = completedGoals.some((g) => g.difficulty === "Medium" || g.difficulty === "Hard");
  const residents = getCurrentResidents();
  const active = residents.filter((r) => !r.isGrave);

  if (hasMedOrHard) {
    active.forEach((r) => { r.strikes = 0; });
  } else if (completedGoals.length === 0 && active.length > 0) {
    active[0].strikes += 1.5;
    if (active.length > 1) active[1].strikes += 0.5;
  } else if (completedGoals.length > 0 && active.length > 0) {
    active[0].strikes += 1.0;
  }

  residents.forEach((r) => {
    if (!r.isGrave && r.strikes >= 3) {
      r.isGrave = true;
      r.passedQuarter = game.quarter;
      r.vx = 0;
      r.vy = 0;
      r.bubbleText = "";
      r.bubbleTimer = 0;
    }
  });

  recalculateXp();
  saveGame();
  renderNeedsStrip();
  renderCarousel();
  renderFamilyPanel();
}

function getRelationshipSummary(residents) {
  const alive = residents.filter((r) => !r.isGrave);
  if (alive.length < 2) return alive.length === 1 ? `${alive[0].name.split(" ")[0]} solo` : "No active residents";
  const scores = [];
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i];
      const b = alive[j];
      const val = getAffinity(a.id, b.id);
      const label = val >= 55 ? "Friends" : val <= 0 ? "Tiff" : "Neutral";
      scores.push(`${a.name.split(" ")[0]} & ${b.name.split(" ")[0]}: ${label} (${val})`);
    }
  }
  return scores.join(" • ");
}

function getDailyGiftAllowance() {
  const pct = game.dailyLog?.[getTodayKey()];
  const cfg = PET_CONFIG.giftAllowanceByDaily || {
    perfect: 3,
    good: 2,
    partial: 1,
    base: 1,
  };
  if (pct === 100) return cfg.perfect;
  if (typeof pct === "number" && pct >= 60) return cfg.good;
  if (typeof pct === "number" && pct >= 1) return cfg.partial;
  return cfg.base;
}

function getGiftsUsedToday() {
  return game.giftUsageByDate?.[getTodayKey()] || 0;
}

function renderGiftButton() {
  const btn = document.getElementById("gift-btn");
  if (!btn) return;
  const allowance = getDailyGiftAllowance();
  const used = getGiftsUsedToday();
  const remaining = Math.max(0, allowance - used);
  const hasAlive = getCurrentResidents().some((r) => !r.isGrave);
  btn.textContent = `🎁 Gift (${remaining}/${allowance})`;
  btn.disabled = remaining <= 0 || !hasAlive;
}

function pushNiceInteraction() {
  const residents = getCurrentResidents().filter((r) => !r.isGrave);
  if (residents.length === 0) return;

  const todayKey = getTodayKey();
  const allowance = getDailyGiftAllowance();
  const used = getGiftsUsedToday();
  if (used >= allowance) {
    renderGiftButton();
    return;
  }
  game.giftUsageByDate[todayKey] = used + 1;

  const wCfg = PET_CONFIG.worlds[game.world] || PET_CONFIG.worlds.domestic;
  const gifts = wCfg.forageGifts || ["🎁", "🍖"];
  const giver = residents.find((r) => r.id === inspectedResidentId) || residents[0];
  const receiver = residents.find((r) => r.id !== giver.id) || giver;
  const token = gifts[Math.floor(Math.random() * gifts.length)];

  if (token === "🍖" || token === "🦐" || token === "🍞" || token === "🫐") {
    game.foodLevel = Math.min(100, game.foodLevel + 20);
  }

  giver.play = Math.min(100, giver.play + 10);
  giver.affection = Math.min(100, giver.affection + 12);
  receiver.affection = Math.min(100, receiver.affection + 18);
  receiver.hunger = Math.min(100, receiver.hunger + 10);

  if (receiver.id !== giver.id) {
    adjustAffinity(giver.id, receiver.id, 12);
    setBubble(giver, `${token}→${receiver.name.split(" ")[0]}`, 60);
    setBubble(receiver, `${token}♥`, 60);
  } else {
    setBubble(giver, `${token}✨`, 60);
  }

  inspectedResidentId = giver.id;
  saveGame();
  renderNeedsStrip(giver);
  renderGiftButton();
  renderCarousel();
}

function canActOnGrave(grave) {
  const passedRank = PET_CONFIG.quarterOrder[grave.passedQuarter] || 1;
  const currentRank = PET_CONFIG.quarterOrder[game.quarter] || 1;
  return currentRank > passedRank;
}

function getGraveTooltipText(grave) {
  const nextStep = canActOnGrave(grave)
    ? "Click to Revive or Replace"
    : "Until next quarter";
  return `🪦 ${grave.name} • Passed ${grave.passedQuarter || game.quarter}\n${nextStep}`;
}

function getResidentTooltipText(r) {
  const stageMeta = getStageMeta(r.stage ?? 3);
  return `${getDisplayEmoji(r)} ${r.name} (${stageMeta.label})\n🍖 ${Math.round(r.hunger)}% • 💧 ${Math.round(r.water)}%\n⚽ ${Math.round(r.play)}% • ♥ ${Math.round(r.affection)}%`;
}

function updatePetButtonLabel() {
  const btn = document.getElementById("pet-btn");
  if (!btn) return;
  btn.textContent = petModeActive ? "🖐️ Pet: ON" : "🖐️ Pet: OFF";
  btn.classList.toggle("primary", petModeActive);
}

function renderNeedsStrip(hoverResident = null) {
  const strip = document.getElementById("needs-strip");
  if (!strip) return;
  const residents = getCurrentResidents().filter((r) => !r.isGrave);
  const target =
    hoverResident ||
    residents.find((r) => r.id === inspectedResidentId) ||
    residents[0];

  if (!target) {
    strip.textContent = "Hover or click a living resident to see Hunger, Water, Play & Affection";
    return;
  }

  const stageMeta = getStageMeta(target.stage ?? 3);
  strip.textContent = `${getDisplayEmoji(target)} ${target.name} (${stageMeta.label}): 🍖 ${Math.round(target.hunger)}% • 💧 ${Math.round(target.water)}% • ⚽ ${Math.round(target.play)}% • ♥ ${Math.round(target.affection)}% • ⚠️ ${target.strikes}/3`;
}

function openGravePanel(grave) {
  hideAllPanels();
  selectedGrave = grave;

  const unlockedAction = canActOnGrave(grave);
  document.getElementById("grave-panel-title").textContent = `${grave.name}'s Grave (${grave.passedQuarter || game.quarter})`;
  document.getElementById("grave-panel-detail").textContent = unlockedAction
    ? `Now in ${game.quarter}: Revive at 0 strikes, or Clear / Replace.`
    : `Stays until the next quarter starts (currently ${game.quarter}).`;

  document.getElementById("revive-grave-btn").disabled = !unlockedAction;
  document.getElementById("replace-grave-btn").disabled = !unlockedAction;
  document.getElementById("grave-panel").classList.add("open");
}

function closeGravePanel() {
  selectedGrave = null;
  document.getElementById("grave-panel").classList.remove("open");
}

function renderFamilyPanel() {
  const wCfg = PET_CONFIG.worlds[game.world] || PET_CONFIG.worlds.domestic;
  const residents = getCurrentResidents();
  const listEl = document.getElementById("family-tree-list");
  document.getElementById("family-panel-title").textContent =
    wCfg.isHumanWorld
      ? "Village Human Family Tree"
      : `${wCfg.label} Family & Growth Log`;

  if (residents.length === 0) {
    listEl.innerHTML = `<p class="panel-note">No residents in ${wCfg.label} yet.</p>`;
    return;
  }

  const byId = Object.fromEntries(residents.map((r) => [r.id, r]));
  listEl.innerHTML = residents
    .map((r) => {
      const stageMeta = getStageMeta(r.stage ?? 3);
      const parents = (r.parentIds || [])
        .map((pid) => byId[pid]?.name || "Founder")
        .join(" + ");
      const children = residents
        .filter((c) => (c.parentIds || []).includes(r.id))
        .map((c) => c.name);

      return `
        <div class="tree-card">
          <div><strong>${getDisplayEmoji(r)} ${r.name}</strong> • ${stageMeta.label} (${r.sex}) ${r.isGrave ? "• 🪦 Grave" : ""}</div>
          <div class="tree-meta">
            Born: ${r.bornYear || 2027} ${r.bornQuarter || "Q1"}
            ${parents ? ` • Parents: ${parents}` : ""}
            ${children.length ? ` • Kids: ${children.join(", ")}` : ""}
          </div>
        </div>`;
    })
    .join("");
}

const canvas = document.getElementById("room");
const ctx = canvas.getContext("2d");
const tooltipEl = document.getElementById("grave-tooltip");

const foodBowl = { x: 48, y: 165 };
const waterBowl = { x: 96, y: 165 };
const ball = { x: 235, y: 158, vx: 0, vy: 0, radius: 10, dragged: false };

let draggedResident = null;

function setBubble(r, text, frames = 55) {
  if (r.isGrave) return;
  r.bubbleText = text;
  r.bubbleTimer = frames;
}

function petResident(r) {
  if (r.isGrave) return;
  r.affection = Math.min(100, r.affection + 20);
  r.play = Math.min(100, r.play + 5);
  r.actionTimer = 40;
  setBubble(r, "♥");
}

function getCanvasPos(evt) {
  const rect = canvas.getBoundingClientRect();
  const clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
  const clientY = evt.touches ? evt.touches[0].clientY : evt.clientY;
  return {
    x: ((clientX - rect.left) / rect.width) * canvas.width,
    y: ((clientY - rect.top) / rect.height) * canvas.height,
  };
}

function findResidentAt(pos) {
  const residents = getCurrentResidents();
  for (let i = residents.length - 1; i >= 0; i--) {
    const r = residents[i];
    if (Math.hypot(pos.x - r.x, pos.y - (r.y - 10)) <= 24) {
      return r;
    }
  }
  return null;
}

function onPointerDown(evt) {
  if (needsYearWorldChoice()) return;
  const pos = getCanvasPos(evt);
  const residents = getCurrentResidents();

  if (residents.length === 0) {
    document.getElementById("adopt-toggle-btn").click();
    return;
  }

  if (game.ballOut && Math.hypot(pos.x - ball.x, pos.y - ball.y) <= ball.radius + 8) {
    ball.dragged = true;
    ball.vx = 0;
    ball.vy = 0;
    return;
  }

  const hit = findResidentAt(pos);
  if (hit) {
    if (hit.isGrave) {
      openGravePanel(hit);
      return;
    }
    inspectedResidentId = hit.id;
    draggedResident = hit;
    hit.vy = 0;
    if (petModeActive) {
      petResident(hit);
    }
    renderNeedsStrip(hit);
    saveGame();
  }
}

function onPointerMove(evt) {
  const pos = getCanvasPos(evt);
  const hovered = findResidentAt(pos);

  if (hovered && !hovered.isGrave) {
    renderNeedsStrip(hovered);
  } else if (!evt.touches) {
    renderNeedsStrip(null);
  }

  if (!evt.touches && tooltipEl) {
    if (hovered) {
      tooltipEl.textContent = hovered.isGrave
        ? getGraveTooltipText(hovered)
        : getResidentTooltipText(hovered);
      tooltipEl.style.display = "block";
      tooltipEl.style.left = `${Math.min(185, Math.max(8, pos.x - 24))}px`;
      tooltipEl.style.top = `${Math.max(8, pos.y - 62)}px`;
    } else {
      tooltipEl.style.display = "none";
    }
  }

  if (!draggedResident && !ball.dragged) return;
  evt.preventDefault();
  if (ball.dragged) {
    ball.x = Math.max(16, Math.min(canvas.width - 16, pos.x));
    ball.y = Math.max(24, Math.min(168, pos.y));
  } else if (draggedResident) {
    draggedResident.x = Math.max(22, Math.min(canvas.width - 22, pos.x));
    draggedResident.y = Math.max(30, Math.min(165, pos.y));
    if (petModeActive && Math.random() < 0.12) {
      petResident(draggedResident);
      renderNeedsStrip(draggedResident);
    }
  }
}

function onPointerUp() {
  if (ball.dragged) {
    ball.dragged = false;
    ball.vx = (Math.random() > 0.5 ? 1 : -1) * 3.5;
    ball.vy = -4;
  }
  if (draggedResident) {
    draggedResident.vy = -2.0;
    draggedResident = null;
  }
}

canvas.addEventListener("pointerdown", onPointerDown);
canvas.addEventListener("pointermove", onPointerMove);
canvas.addEventListener("pointerleave", () => {
  if (tooltipEl) tooltipEl.style.display = "none";
  renderNeedsStrip(null);
});
window.addEventListener("pointerup", onPointerUp);

function stepSimulation() {
  if (needsYearWorldChoice()) return;

  if (game.ballOut && !ball.dragged) {
    ball.vy += 0.35;
    ball.x += ball.vx;
    ball.y += ball.vy;
    ball.vx *= 0.985;

    if (ball.y > 164) {
      ball.y = 164;
      if (Math.abs(ball.vy) > 1.2) ball.vy = -ball.vy * 0.62;
      else ball.vy = 0;
    }
    if (ball.x < 16 || ball.x > canvas.width - 16) {
      ball.vx *= -0.75;
      ball.x = Math.max(16, Math.min(canvas.width - 16, ball.x));
    }
  }

  const residents = getCurrentResidents();
  for (let i = 0; i < residents.length; i++) {
    const r = residents[i];
    if (r.isGrave) continue;

    r.bobPhase += 0.14;
    if (r.bubbleTimer > 0) {
      r.bubbleTimer--;
      if (r.bubbleTimer === 0) r.bubbleText = "";
    }

    if (r === draggedResident) continue;

    if (r.y < 152 || r.vy !== 0) {
      r.vy += 0.3;
      r.y += r.vy;
      if (r.y >= 152) {
        r.y = 152;
        r.vy = 0;
      }
    }

    r.hunger = Math.max(0, r.hunger - 0.01);
    r.water = Math.max(0, r.water - 0.01);
    r.play = Math.max(0, r.play - 0.008);
    r.affection = Math.max(0, r.affection - 0.007);

    if (Math.random() < 0.004) {
      for (let j = i + 1; j < residents.length; j++) {
        const other = residents[j];
        if (!other.isGrave && Math.abs(r.x - other.x) < 34) {
          const moodBoost = r.hunger > 40 && r.affection > 40 ? 6 : -4;
          adjustAffinity(r.id, other.id, moodBoost);
          setBubble(r, moodBoost > 0 ? "💬♥" : "💢");
          setBubble(other, moodBoost > 0 ? "💬♥" : "😒");
        }
      }
    }

    if (r.actionTimer > 0) {
      r.actionTimer--;
      continue;
    }

    if (r.hunger < 45 && game.foodLevel > 0) {
      r.targetX = foodBowl.x;
    } else if (r.water < 45 && game.waterLevel > 0) {
      r.targetX = waterBowl.x;
    } else if (game.ballOut && r.play < 65 && Math.abs(ball.x - r.x) < 80) {
      r.targetX = ball.x;
    }

    const dx = r.targetX - r.x;
    if (Math.abs(dx) > 4) {
      r.vx = Math.sign(dx) * 1.1;
      r.x += r.vx;
    } else if (Math.abs(r.x - foodBowl.x) < 12 && r.hunger < 45 && game.foodLevel > 0) {
      r.hunger = Math.min(100, r.hunger + 40);
      game.foodLevel = Math.max(0, game.foodLevel - 20);
      r.actionTimer = 45;
      setBubble(r, "😋");
    } else if (Math.abs(r.x - waterBowl.x) < 12 && r.water < 45 && game.waterLevel > 0) {
      r.water = Math.min(100, r.water + 40);
      game.waterLevel = Math.max(0, game.waterLevel - 20);
      r.actionTimer = 45;
      setBubble(r, "💧");
    } else if (game.ballOut && Math.abs(r.x - ball.x) < 18 && r.play < 65) {
      r.play = Math.min(100, r.play + 25);
      ball.vx = (r.vx >= 0 ? 1 : -1) * 4;
      ball.vy = -3.5;
      r.actionTimer = 30;
      setBubble(r, "🎾");
    } else {
      r.targetX = 35 + Math.random() * (canvas.width - 70);
    }
  }
}

function drawRoom() {
  const wCfg = PET_CONFIG.worlds[game.world] || PET_CONFIG.worlds.domestic;
  const prop = PET_CONFIG.seasonalProps[game.quarter] || PET_CONFIG.seasonalProps.Q1;

  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, wCfg.skyTop);
  grad.addColorStop(0.72, wCfg.skyTop);
  grad.addColorStop(0.72, wCfg.floorTop);
  grad.addColorStop(1, wCfg.floorBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.font = `${prop.size}px sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(prop.emoji, prop.x, prop.y);

  ctx.font = "19px sans-serif";
  ctx.fillText(wCfg.foodIcon.trim(), foodBowl.x, foodBowl.y);
  ctx.fillText(wCfg.waterIcon.trim(), waterBowl.x, waterBowl.y);

  ctx.fillStyle = "rgba(0,0,0,0.16)";
  ctx.fillRect(foodBowl.x - 14, foodBowl.y + 6, 28, 4);
  ctx.fillStyle = "#c97a4b";
  ctx.fillRect(foodBowl.x - 14, foodBowl.y + 6, (28 * game.foodLevel) / 100, 4);

  ctx.fillStyle = "rgba(0,0,0,0.16)";
  ctx.fillRect(waterBowl.x - 14, waterBowl.y + 6, 28, 4);
  ctx.fillStyle = "#4d90c9";
  ctx.fillRect(waterBowl.x - 14, waterBowl.y + 6, (28 * game.waterLevel) / 100, 4);

  if (game.ballOut) {
    ctx.font = "18px sans-serif";
    ctx.fillText(wCfg.ballIcon, ball.x, ball.y + 5);
  }

  const residents = getCurrentResidents();
  if (residents.length === 0) {
    ctx.font = "12px sans-serif";
    ctx.fillStyle = "#5c524b";
    ctx.fillText(`Empty ${wCfg.label} room — click + Adopt to pick your first resident`, canvas.width / 2, 100);
    return;
  }

  for (const r of residents) {
    if (r.isGrave) {
      ctx.font = "28px sans-serif";
      ctx.fillText(PET_CONFIG.graveIcon, r.x, r.y);
      continue;
    }

    const stageMeta = getStageMeta(r.stage ?? 3);
    const bounce = r === draggedResident ? -6 : Math.abs(Math.sin(r.bobPhase)) * -3.5;
    const fontSize = Math.round(30 * stageMeta.scale);

    ctx.save();
    ctx.translate(r.x, r.y + bounce);
    if (r.vx < -0.05) ctx.scale(-1, 1);

    ctx.font = `${fontSize}px sans-serif`;
    ctx.fillText(getDisplayEmoji(r), 0, 0);
    ctx.restore();

    if (r.bubbleText) {
      ctx.font = "12px sans-serif";
      ctx.fillStyle = "#2c2623";
      ctx.fillText(r.bubbleText, r.x, r.y - 32);
    }
  }
}

let slideIdx = 0;

function getSlides() {
  const { avg } = getDailyStats();
  const residents = getCurrentResidents();
  const graves = residents.filter((r) => r.isGrave).length;
  const maxStrikes = Math.max(0, ...residents.map((r) => r.strikes));
  const prop = PET_CONFIG.seasonalProps[game.quarter] || PET_CONFIG.seasonalProps.Q1;
  return [
    `✨ ${game.quarter} (${prop.season} ${prop.emoji}) XP: ${game.quarterXp}`,
    graves > 0
      ? `🪦 ${graves} Grave(s) • Strikes: ${maxStrikes}/3.0`
      : `💖 Strikes: ${maxStrikes} / 3.0 • ${getRelationshipSummary(residents)}`,
    avg !== null
      ? `☀️ Quarter Dailies: ${avg}% avg`
      : `☀️ Quarter Dailies: Not logged yet`,
  ];
}

function renderCarousel() {
  const slides = getSlides();
  const unlocked = isUnlocked();
  const residents = getCurrentResidents();
  const worldSelect = document.getElementById("world-select");
  const testQuarterSelect = document.getElementById("test-quarter");
  const lockedYearWorld = game.worldByYear[String(game.year)];

  document.getElementById("quarter-pill").textContent = `${game.year} • ${game.quarter}`;
  worldSelect.value = game.world;
  worldSelect.disabled = !isFreeWorldSwitch() && Boolean(lockedYearWorld);

  testQuarterSelect.value = game.quarter;
  testQuarterSelect.disabled = !isFreeQuarterSwitch();

  document.getElementById("xp-readout").textContent = unlocked
    ? `${game.quarterXp} Qtr XP`
    : "Locked (< 2027)";
  document.getElementById("pets-count").textContent =
    `Residents: ${residents.length} / ${PET_CONFIG.maxResidentsPerYear}`;
  document.getElementById("lock-status").textContent = unlocked
    ? (isFreeWorldSwitch() ? "World switch: Unlocked (Test)" : `Locked to ${game.year} world`)
    : "Unlocks after Dec 31, 2026";
  document.getElementById("ball-toggle-btn").textContent = game.ballOut ? "⚽ Ball: Out" : "📦 Ball: Away";
  renderGiftButton();

  const displaySlides = unlocked ? slides : ["⏳ Activates after Dec 31, 2026"];
  slideIdx = slideIdx % displaySlides.length;
  document.getElementById("carousel-track").innerHTML = displaySlides
    .map((s) => `<div class="slide">${s}</div>`)
    .join("");
  document.getElementById("carousel-track").style.transform = `translateX(-${slideIdx * 100}%)`;
}

function renderAdoptPanel() {
  const wCfg = PET_CONFIG.worlds[game.world] || PET_CONFIG.worlds.domestic;
  const residents = getCurrentResidents();
  const container = document.getElementById("adopt-choices");
  const breedingBox = document.getElementById("breeding-box");
  const atCap = residents.length >= PET_CONFIG.maxResidentsPerYear;
  const qtrKey = `${game.year}|${game.world}|${game.quarter}`;
  const alreadyAdoptedThisQtr = Boolean(game.adoptedByYearWorldQuarter[qtrKey]);

  document.getElementById("adopt-panel-title").textContent =
    residents.length === 0
      ? `Pick Your First ${wCfg.label} Resident for ${game.quarter}`
      : `Adopt or Grow Family in ${wCfg.label} (Max 4/Year)`;

  if (atCap) {
    container.innerHTML = `<div class="full-span" style="text-align:center;">Max 4 residents reached in ${wCfg.label}.</div>`;
  } else if (alreadyAdoptedThisQtr) {
    container.innerHTML = `<div class="full-span" style="text-align:center;">Already adopted in ${game.quarter}. Advance to next quarter to adopt again.</div>`;
  } else {
    container.innerHTML = wCfg.roster
      .map(
        (item, idx) => `
        <div class="adopt-card">
          <span class="adopt-emoji">${item.emoji}</span>
          <div><strong>${item.name}</strong></div>
          <button type="button" style="margin-top:6px;" onclick="adoptResident(${idx})">Pick</button>
        </div>`
      )
      .join("");
  }

  const pair = findOppositeSexSameSpeciesPair(residents);
  if (!atCap && pair) {
    const [a, b] = pair;
    breedingBox.innerHTML = `<button type="button" class="primary" style="width:100%;" onclick="haveBabyFromPair('${a.id}','${b.id}')">🍼 ${a.name.split(" ")[0]} + ${b.name.split(" ")[0]} (Same Species, Opposite Sex) → Have Baby</button>`;
  } else {
    breedingBox.innerHTML = "";
  }
  renderGiftButton();
}

window.adoptResident = function (rosterIndex) {
  if (needsYearWorldChoice()) return;
  const residents = getCurrentResidents();
  const qtrKey = `${game.year}|${game.world}|${game.quarter}`;
  if (residents.length >= PET_CONFIG.maxResidentsPerYear || game.adoptedByYearWorldQuarter[qtrKey]) return;

  const wCfg = PET_CONFIG.worlds[game.world] || PET_CONFIG.worlds.domestic;
  const chosen = wCfg.roster[rosterIndex] || wCfg.roster[0];
  const created = makeResident(chosen, 65 + residents.length * 52, 152, game.year, game.quarter, []);
  residents.push(created);
  inspectedResidentId = created.id;
  game.adoptedByYearWorldQuarter[qtrKey] = true;

  saveGame();
  renderNeedsStrip(created);
  renderAdoptPanel();
  renderFamilyPanel();
  renderCarousel();
  document.getElementById("adopt-panel").classList.remove("open");
};

window.haveBabyFromPair = function (parentAId, parentBId) {
  const residents = getCurrentResidents();
  if (residents.length >= PET_CONFIG.maxResidentsPerYear) return;
  const parentA = residents.find((r) => r.id === parentAId);
  const parentB = residents.find((r) => r.id === parentBId);
  if (!parentA || !parentB) return;

  if (createBabyInList(residents, parentA, parentB, game.year, game.quarter)) {
    saveGame();
    renderAdoptPanel();
    renderFamilyPanel();
    renderCarousel();
  }
};

document.getElementById("revive-grave-btn").addEventListener("click", () => {
  if (!selectedGrave || !canActOnGrave(selectedGrave)) return;
  selectedGrave.isGrave = false;
  selectedGrave.passedQuarter = null;
  selectedGrave.strikes = 0;
  selectedGrave.hunger = 80;
  selectedGrave.water = 80;
  selectedGrave.play = 80;
  selectedGrave.affection = 80;
  selectedGrave.vx = 1.1;
  inspectedResidentId = selectedGrave.id;
  setBubble(selectedGrave, "✨", 60);
  closeGravePanel();
  saveGame();
  renderNeedsStrip(selectedGrave);
  renderFamilyPanel();
  renderCarousel();
});

document.getElementById("replace-grave-btn").addEventListener("click", () => {
  if (!selectedGrave || !canActOnGrave(selectedGrave)) return;
  const residents = getCurrentResidents();
  const idx = residents.findIndex((r) => r.id === selectedGrave.id);
  if (idx >= 0) {
    residents.splice(idx, 1);
  }
  closeGravePanel();
  saveGame();
  renderNeedsStrip();
  renderAdoptPanel();
  renderFamilyPanel();
  renderCarousel();
  document.getElementById("adopt-panel").classList.add("open");
});

document.getElementById("close-grave-btn").addEventListener("click", closeGravePanel);

document.getElementById("world-select").addEventListener("change", (e) => {
  const nextWorld = e.target.value;
  const lockedWorld = game.worldByYear[String(game.year)];
  if (!isFreeWorldSwitch() && lockedWorld && lockedWorld !== nextWorld) {
    e.target.value = lockedWorld;
    return;
  }
  game.world = nextWorld;
  inspectedResidentId = null;
  hideAllPanels();
  saveGame();
  renderNeedsStrip();
  renderAdoptPanel();
  renderFamilyPanel();
  renderCarousel();
});

document.getElementById("pet-btn").addEventListener("click", () => {
  petModeActive = !petModeActive;
  updatePetButtonLabel();
});

document.getElementById("gift-btn").addEventListener("click", () => {
  pushNiceInteraction();
});

document.getElementById("feed-btn").addEventListener("click", () => {
  game.foodLevel = 100;
  saveGame();
});

document.getElementById("water-btn").addEventListener("click", () => {
  game.waterLevel = 100;
  saveGame();
});

document.getElementById("ball-toggle-btn").addEventListener("click", () => {
  game.ballOut = !game.ballOut;
  if (game.ballOut) {
    ball.x = 220;
    ball.y = 110;
    ball.vx = 3;
    ball.vy = -2;
  }
  saveGame();
  renderCarousel();
});

document.getElementById("adopt-toggle-btn").addEventListener("click", () => {
  if (needsYearWorldChoice()) return;
  const isOpen = document.getElementById("adopt-panel").classList.contains("open");
  hideAllPanels();
  renderAdoptPanel();
  if (!isOpen) document.getElementById("adopt-panel").classList.add("open");
});

document.getElementById("family-toggle-btn").addEventListener("click", () => {
  const isOpen = document.getElementById("family-panel").classList.contains("open");
  hideAllPanels();
  renderFamilyPanel();
  if (!isOpen) document.getElementById("family-panel").classList.add("open");
});

document.getElementById("test-toggle-btn").addEventListener("click", () => {
  const isOpen = document.getElementById("test-panel").classList.contains("open");
  hideAllPanels();
  if (!isOpen) document.getElementById("test-panel").classList.add("open");
});

document.getElementById("apply-test-btn").addEventListener("click", () => {
  const pct = Math.max(0, Math.min(100, Number(document.getElementById("test-daily-pct").value) || 0));
  const wkNum = Math.max(1, Math.min(12, Number(document.getElementById("test-week-num").value) || 1));
  const presetKey = document.getElementById("test-goal-preset").value;

  if (isFreeQuarterSwitch()) {
    game.quarter = document.getElementById("test-quarter").value;
  }

  const todayKey = getTodayKey();
  game.dailyLog[todayKey] = pct;

  applyWeeklyResult(wkNum, GOAL_PRESETS[presetKey] || []);
  renderGiftButton();
  if (selectedGrave) openGravePanel(selectedGrave);
});

document.getElementById("care-check-btn").addEventListener("click", () => {
  applyCareCheck();
});

document.getElementById("next-quarter-btn").addEventListener("click", () => {
  hideAllPanels();
  processQuarterGrowthAndBabies();

  const idx = PET_CONFIG.quarters.indexOf(game.quarter);
  if (idx < PET_CONFIG.quarters.length - 1) {
    game.quarter = PET_CONFIG.quarters[idx + 1];
    game.quarterXp = 0;
    game.carePenaltyTotal = 0;
    game.weeks = [];
    game.dailyLog = {};
  } else {
    game.year += 1;
    game.quarter = "Q1";
    game.quarterXp = 0;
    game.carePenaltyTotal = 0;
    game.weeks = [];
    game.dailyLog = {};
  }
  saveGame();
  renderYearWorldModal();
  renderNeedsStrip();
  renderAdoptPanel();
  renderFamilyPanel();
  renderCarousel();
});

document.getElementById("free-quarter-switch").addEventListener("change", () => {
  renderCarousel();
  if (selectedGrave) openGravePanel(selectedGrave);
});

document.getElementById("free-world-switch").addEventListener("change", () => {
  if (!isFreeWorldSwitch() && game.worldByYear[String(game.year)]) {
    game.world = game.worldByYear[String(game.year)];
  }
  saveGame();
  renderNeedsStrip();
  renderAdoptPanel();
  renderCarousel();
});

document.getElementById("override-date-lock").addEventListener("change", renderCarousel);

document.getElementById("reset-save-btn").addEventListener("click", () => {
  hideAllPanels();
  inspectedResidentId = null;
  petModeActive = false;
  updatePetButtonLabel();
  game = createInitialState(2027);
  saveGame();
  renderYearWorldModal();
  renderNeedsStrip();
  renderAdoptPanel();
  renderFamilyPanel();
  renderCarousel();
});

document.getElementById("prev-slide").addEventListener("click", () => {
  const total = isUnlocked() ? 3 : 1;
  slideIdx = (slideIdx - 1 + total) % total;
  renderCarousel();
});

document.getElementById("next-slide").addEventListener("click", () => {
  const total = isUnlocked() ? 3 : 1;
  slideIdx = (slideIdx + 1) % total;
  renderCarousel();
});

setInterval(() => {
  if (isUnlocked()) {
    stepSimulation();
  }
  drawRoom();
}, 30);

updatePetButtonLabel();
renderYearWorldModal();
renderNeedsStrip();
renderCarousel();
renderAdoptPanel();
renderFamilyPanel();