export const CHARACTER_LAYOUT = {
  fullLayout: {
    fieldOrder: [
      { key: "race", label: "Race" },
      { key: "age", label: "Age" },
      { key: "classes", label: "Classes" },
      { key: "profession", label: "Profession" },
      { key: "friendWith", label: "Friend With" },
      { key: "enemyWith", label: "Enemy With" },
    ],
    sectionOrder: ["personality", "roleplayTips", "family", "backstory", "motivations", "secrets"],
  },
  compactLayout: {
    fieldOrder: [
      { key: "race", label: "Race" },
      { key : "age", label: "Age" },
      { key: "profession", label: "Profession" },
    ],
    sectionOrder: ["personality", "motivations", "secrets", "roleplayTips"],
  },
};
