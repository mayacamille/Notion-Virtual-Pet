const PET_CONFIG = {
  activeAfter: new Date("2026-12-31T23:59:59"),
  storageKey: "pet_12wk_state_v2",
  maxPetsPerYear: 4,

  xpByDifficulty: {
    Easy: 5,
    Medium: 10,
    Hard: 15,
  },

  // Full-body animal emojis
  starterPet: {
    id: "pet-1",
    name: "Cat",
    emoji: "🐈",
  },

  adoptionRoster: [
    { id: "dog", name: "Dog", emoji: "🐕" },
    { id: "cat", name: "Cat", emoji: "🐈" },
    { id: "rabbit", name: "Rabbit", emoji: "🐇" },
    { id: "fox", name: "Fox", emoji: "🦊" },
    { id: "bear", name: "Bear", emoji: "🐻" },
    { id: "frog", name: "Frog", emoji: "🐸" },
  ],

  goalPresets: {
    none: [],
    easy: [{ difficulty: "Easy" }],
    medium: [{ difficulty: "Medium" }],
    hard: [{ difficulty: "Hard" }],
    hard_easy: [{ difficulty: "Hard" }, { difficulty: "Easy" }],
  },
};