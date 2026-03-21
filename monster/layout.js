export const MONSTER_LAYOUT = {
  leftColumnSections: ["traits"],
  rightColumnSections: ["actions", "spells", "bonusActions", "reactions", "legendaryActions", "mythicActions", "lairActions"],
  summaryRows: [
    { key: "armorClass", label: "AC" },
    { key: "initiative", label: "Initiative" },
    { key: "hitPoints", label: "HP" },
    { key: "speed", label: "Speed" },
  ],
  detailRows: [
    { key: "resistances", label: "Resistances", aliases: ["resistances", "damage resistances", "damage-resistances", "damage_resistances"] },
    { key: "immunities", label: "Immunities", aliases: ["immunities", "damage immunities", "damage-immunities", "damage_immunities"] },
    { key: "vulnerabilities", label: "Vulnerabilities", aliases: ["vulnerabilities", "damage vulnerabilities", "damage-vulnerabilities", "damage_vulnerabilities"] },
    { key: "conditionImmunities", label: "Condition Immunities", aliases: ["condition immunities", "condition-immunities", "condition_immunities"] },
    { key: "skills", label: "Skills", aliases: ["skills"] },
    { key: "senses", label: "Senses", aliases: ["senses"] },
    { key: "languages", label: "Languages", aliases: ["languages"] },
    { key: "challenge", label: "Challenge", aliases: ["challenge", "cr"] },
  ],
  abilityNames: { str: "STR", dex: "DEX", con: "CON", int: "INT", wis: "WIS", cha: "CHA" },
  abilityTableGroups: [["str", "dex", "con"], ["int", "wis", "cha"]],
};
