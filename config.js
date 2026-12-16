const PET_CONFIG = {
  activeAfter: new Date("2026-12-31T23:59:59"),
  storageKey: "pet_12wk_worlds_v8",
  legacyKeys: [
    "pet_12wk_worlds_v1",
    "pet_12wk_worlds_v2",
    "pet_12wk_worlds_v3",
    "pet_12wk_worlds_v4",
    "pet_12wk_worlds_v5",
    "pet_12wk_worlds_v6",
    "pet_12wk_worlds_v7",
  ],
  maxResidentsPerYear: 4,
  carePenaltyPerNeed: 0.1,
  lowCareThreshold: 35,
  highPerformanceThreshold: 80,
  bondAutoBabyThreshold: 60,
  bondDailyThreshold: 70,
  wellCaredNeedThreshold: 65,
  graveIcon: "🪦",

  giftAllowanceByDaily: {
    perfect: 3,   // 100% daily completion
    good: 2,      // 60% - 99% daily completion
    partial: 1,   // 1% - 59% daily completion
    base: 1,      // 0% or not logged yet
  },

  quarters: ["Q1", "Q2", "Q3", "Q4"],

  quarterOrder: {
    Q1: 1,
    Q2: 2,
    Q3: 3,
    Q4: 4,
  },

  growthStages: [
    { stage: 0, label: "Baby", scale: 0.72 },
    { stage: 1, label: "Kid", scale: 0.84 },
    { stage: 2, label: "Teen", scale: 0.94 },
    { stage: 3, label: "Adult", scale: 1.0 },
  ],

  seasonalProps: {
    Q1: { season: "Winter", emoji: "🎄", x: 318, y: 128, size: 32 },
    Q2: { season: "Spring", emoji: "🌸", x: 322, y: 132, size: 24 },
    Q3: { season: "Summer", emoji: "☀️", x: 332, y: 34, size: 28 },
    Q4: { season: "Fall", emoji: "🎃", x: 324, y: 164, size: 24 },
  },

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
        { id: "cat", speciesId: "cat", name: "Cat", emoji: "🐈", babyEmoji: "🐱", sex: "F", stage: 3 },
        { id: "dog", speciesId: "dog", name: "Dog", emoji: "🐕", babyEmoji: "🐶", sex: "M", stage: 3 },
        { id: "rabbit", speciesId: "rabbit", name: "Rabbit", emoji: "🐇", babyEmoji: "🐰", sex: "F", stage: 3 },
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
        { id: "fish", speciesId: "fish", name: "Fish", emoji: "🐠", babyEmoji: "🐟", sex: "F", stage: 3 },
        { id: "tropical", speciesId: "tropical", name: "Tropical", emoji: "🐡", babyEmoji: "🐟", sex: "M", stage: 3 },
        { id: "turtle", speciesId: "turtle", name: "Turtle", emoji: "🐢", babyEmoji: "🐢", sex: "F", stage: 3 },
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
          id: "villager-f",
          speciesId: "human",
          name: "Clara (F)",
          emoji: "🧍🏽‍♀️",
          babyEmoji: "👶🏽",
          stageEmojis: ["👶🏽", "🧒🏽", "🧑🏽", "🧍🏽‍♀️"],
          sex: "F",
          stage: 3,
        },
        {
          id: "villager-m",
          speciesId: "human",
          name: "Rowan (M)",
          emoji: "🧍🏻",
          babyEmoji: "👶🏽",
          stageEmojis: ["👶🏽", "🧒🏻", "🧑🏻", "🧍🏻"],
          sex: "M",
          stage: 3,
        },
        {
          id: "villager-baby",
          speciesId: "human",
          name: "Sprout",
          emoji: "👶🏽",
          babyEmoji: "👶🏽",
          stageEmojis: ["👶🏽", "🧒🏽", "🧑🏽", "🧍🏽‍♀️"],
          sex: "F",
          stage: 0,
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
        { id: "dragon", speciesId: "dragon", name: "Dragon", emoji: "🐉", babyEmoji: "🐣", sex: "M", stage: 3 },
        { id: "unicorn", speciesId: "unicorn", name: "Unicorn", emoji: "🦄", babyEmoji: "🐴", sex: "F", stage: 3 },
        { id: "owl", speciesId: "owl", name: "Owl", emoji: "🦉", babyEmoji: "🐣", sex: "F", stage: 3 },
      ],
    },
  },

  goalPresets: {
    none: [],
    easy: [{ difficulty: "Easy" }],
    medium: [{ difficulty: "Medium" }],
    hard: [{ difficulty: "Hard" }],
    hard_easy: [{ difficulty: "Hard" }, { difficulty: "Easy" }],
  },
};