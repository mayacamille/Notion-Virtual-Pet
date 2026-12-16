// ============================================================================
// 1. GLOBAL DATES, STORAGE KEYS & CORE CAPS
// ============================================================================
const PET_CONFIG = {
  // Date when live 2027 rules activate unless overridden in Test mode
  activeAfter: new Date("2026-12-31T23:59:59"),

  // Current save key + legacy save keys cleared on startup
  storageKey: "pet_12wk_worlds_v11",
  legacyKeys: [
    "pet_12wk_worlds_v1",
    "pet_12wk_worlds_v2",
    "pet_12wk_worlds_v3",
    "pet_12wk_worlds_v4",
    "pet_12wk_worlds_v5",
    "pet_12wk_worlds_v6",
    "pet_12wk_worlds_v7",
    "pet_12wk_worlds_v8",
    "pet_12wk_worlds_v9",
    "pet_12wk_worlds_v10",
  ],

  // Yearly cap, initial needs, care check thresholds & baby/bond rules
  maxResidentsPerYear: 4,
  startingNeedValue: 85,
  carePenaltyPerNeed: 0.1,        // -0.1 XP per need below lowCareThreshold (35)
  lowCareThreshold: 35,
  highPerformanceThreshold: 80,   // >= 80% dailies + 0 strikes auto-baby threshold
  bondAutoBabyThreshold: 60,      // >= 60 relationship affinity threshold
  bondDailyThreshold: 70,         // >= 70% dailies + 0 strikes + bond >= 60 + well-kept needs
  wellCaredNeedThreshold: 65,

  // Canvas markers & crib placement
  graveIcon: "🪦",
  poopIcon: "💩",
  pregnantIcon: "🤰",
  retiredIcon: "🏖️",
  crib: {
    x: 278,
    y: 152,
    snapRadius: 42,
    careRadius: 52,
    emoji: "🛏️",
  },

  // ==========================================================================
  // 2. DAILY GIFT ALLOWANCE, QUARTERS, GROWTH STAGES & SEASONAL PROPS
  // ==========================================================================
  giftAllowanceByDaily: {
    perfect: 3,   // 100% dailies
    good: 2,      // 60-99% dailies
    partial: 1,   // 1-59% dailies
    base: 1,      // 0% or unlogged
  },

  quarters: ["Q1", "Q2", "Q3", "Q4"],

  quarterOrder: {
    Q1: 1,
    Q2: 2,
    Q3: 3,
    Q4: 4,
  },

  // Stage 0 = Baby (born babies), Stage 1 = Kid, Stage 2 = Teen, Stage 3 = Adult (adopted)
  growthStages: [
    { stage: 0, label: "Baby", scale: 0.72 },
    { stage: 1, label: "Kid", scale: 0.84 },
    { stage: 2, label: "Teen", scale: 0.94 },
    { stage: 3, label: "Adult", scale: 1.0 },
  ],

  // Seasonal canvas props per quarter
  seasonalProps: {
    Q1: { season: "Winter", emoji: "🎄", x: 318, y: 128, size: 32 },
    Q2: { season: "Spring", emoji: "🌸", x: 322, y: 132, size: 24 },
    Q3: { season: "Summer", emoji: "☀️", x: 332, y: 34, size: 28 },
    Q4: { season: "Fall", emoji: "🎃", x: 324, y: 164, size: 24 },
  },

  // ==========================================================================
  // 3. WEEKLY GOAL XP & WORLD DEFINITIONS (DOMESTIC, AQUARIUM, VILLAGE, FANTASY)
  // ==========================================================================
  xpByDifficulty: {
    Easy: 5,
    Medium: 10,
    Hard: 15,
  },

  worlds: {
    domestic: {
      label: "Domestic",
      icon: "🐾",
      isHumanWorld: false,
      skyTop: "#fbf6ee",
      floorTop: "#e2d2bc",
      floorBottom: "#d8c4a8",
      foodIcon: "🍖",
      waterIcon: "💧",
      ballIcon: "⚽",
      forageGifts: ["🍖", "🦴", "🪶", "🧶"],
      roster: [
        { id: "cat-f", speciesId: "cat", baseName: "Cat", emoji: "🐈", babyEmoji: "🐱", sex: "F", stage: 3 },
        { id: "cat-m", speciesId: "cat", baseName: "Cat", emoji: "🐈", babyEmoji: "🐱", sex: "M", stage: 3 },
        { id: "dog-f", speciesId: "dog", baseName: "Dog", emoji: "🐕", babyEmoji: "🐶", sex: "F", stage: 3 },
        { id: "dog-m", speciesId: "dog", baseName: "Dog", emoji: "🐕", babyEmoji: "🐶", sex: "M", stage: 3 },
        { id: "rabbit-f", speciesId: "rabbit", baseName: "Rabbit", emoji: "🐇", babyEmoji: "🐰", sex: "F", stage: 3 },
        { id: "rabbit-m", speciesId: "rabbit", baseName: "Rabbit", emoji: "🐇", babyEmoji: "🐰", sex: "M", stage: 3 },
      ],
    },

    aquarium: {
      label: "Aquarium",
      icon: "🐠",
      isHumanWorld: false,
      skyTop: "#dff2f8",
      floorTop: "#b8dce8",
      floorBottom: "#9bc7d6",
      foodIcon: "🦐",
      waterIcon: "🫧",
      ballIcon: "🔮",
      forageGifts: ["🦐", "🐚", "🪸", "🫧"],
      roster: [
        { id: "fish-f", speciesId: "fish", baseName: "Fish", emoji: "🐠", babyEmoji: "🐟", sex: "F", stage: 3 },
        { id: "fish-m", speciesId: "fish", baseName: "Fish", emoji: "🐠", babyEmoji: "🐟", sex: "M", stage: 3 },
        { id: "tropical-f", speciesId: "tropical", baseName: "Tropical", emoji: "🐡", babyEmoji: "🐟", sex: "F", stage: 3 },
        { id: "tropical-m", speciesId: "tropical", baseName: "Tropical", emoji: "🐡", babyEmoji: "🐟", sex: "M", stage: 3 },
        { id: "turtle-f", speciesId: "turtle", baseName: "Turtle", emoji: "🐢", babyEmoji: "🐢", sex: "F", stage: 3 },
        { id: "turtle-m", speciesId: "turtle", baseName: "Turtle", emoji: "🐢", babyEmoji: "🐢", sex: "M", stage: 3 },
      ],
    },

    village: {
      label: "Village",
      icon: "🏡",
      isHumanWorld: true,
      skyTop: "#f4f6ea",
      floorTop: "#c8d6a8",
      floorBottom: "#b3c48e",
      foodIcon: "🍞",
      waterIcon: "🪣",
      ballIcon: "🏐",
      forageGifts: ["🍞", "💐", "🌷", "🧺"],
      roster: [
        {
          id: "human-f",
          speciesId: "human",
          baseName: "Human",
          emoji: "🧍🏽‍♀️",
          babyEmoji: "👶🏽",
          stageEmojis: ["👶🏽", "🧒🏽", "🧑🏽", "🧍🏽‍♀️"],
          sex: "F",
          stage: 3,
        },
        {
          id: "human-m",
          speciesId: "human",
          baseName: "Human",
          emoji: "🧍🏻",
          babyEmoji: "👶🏽",
          stageEmojis: ["👶🏽", "🧒🏻", "🧑🏻", "🧍🏻"],
          sex: "M",
          stage: 3,
        },
      ],
    },

    fantasy: {
      label: "Fantasy",
      icon: "✨",
      isHumanWorld: false,
      skyTop: "#efe9fa",
      floorTop: "#cfc3e6",
      floorBottom: "#baa9db",
      foodIcon: "🫐",
      waterIcon: "✨",
      ballIcon: "🔮",
      forageGifts: ["🫐", "💎", "🌿", "✨"],
      roster: [
        { id: "dragon-f", speciesId: "dragon", baseName: "Dragon", emoji: "🐉", babyEmoji: "🐣", sex: "F", stage: 3 },
        { id: "dragon-m", speciesId: "dragon", baseName: "Dragon", emoji: "🐉", babyEmoji: "🐣", sex: "M", stage: 3 },
        { id: "unicorn-f", speciesId: "unicorn", baseName: "Unicorn", emoji: "🦄", babyEmoji: "🐴", sex: "F", stage: 3 },
        { id: "unicorn-m", speciesId: "unicorn", baseName: "Unicorn", emoji: "🦄", babyEmoji: "🐴", sex: "M", stage: 3 },
        { id: "owl-f", speciesId: "owl", baseName: "Owl", emoji: "🦉", babyEmoji: "🐣", sex: "F", stage: 3 },
        { id: "owl-m", speciesId: "owl", baseName: "Owl", emoji: "🦉", babyEmoji: "🐣", sex: "M", stage: 3 },
      ],
    },
  },

  // ==========================================================================
  // 4. TEST PANEL GOAL PRESETS
  // ==========================================================================
  goalPresets: {
    none: [],
    easy: [{ difficulty: "Easy" }],
    medium: [{ difficulty: "Medium" }],
    hard: [{ difficulty: "Hard" }],
    hard_easy: [{ difficulty: "Hard" }, { difficulty: "Easy" }],
  },
};