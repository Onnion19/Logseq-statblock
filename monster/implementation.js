import { MONSTER_LAYOUT } from "./layout.js";
import { collectSections, escapeAttr, escapeHtml, formatModifier, getAbilityModifier, getProperty, parseNumericModifier, parseSaveMap } from "../shared/utils.js";
import {
  buildPageContext,
  enrichCreatureEntries,
  insertStarterTemplate,
  renderAbilityTable,
  renderCreatureSection,
  renderSource,
  renderSummaryRow,
  renderTokenizedText,
} from "../shared/renderer-core.js";

const MONSTER_SECTION_DEFINITIONS = [
  { key: "traits", title: "Traits", aliases: ["traits", "special traits", "abilities"], propertyAliases: ["traits"] },
  { key: "spells", title: "Spells", aliases: ["spells", "spellcasting"], propertyAliases: ["spells", "spellcasting"] },
  { key: "actions", title: "Actions", aliases: ["actions"], propertyAliases: ["actions"] },
  { key: "bonusActions", title: "Bonus Actions", aliases: ["bonus actions", "bonus-actions", "bonus_actions"], propertyAliases: ["bonus actions", "bonus-actions", "bonus_actions"] },
  { key: "reactions", title: "Reactions", aliases: ["reactions"], propertyAliases: ["reactions"] },
  { key: "legendaryActions", title: "Legendary Actions", aliases: ["legendary actions", "legendary-actions", "legendary_actions"], propertyAliases: ["legendary actions", "legendary-actions", "legendary_actions"], noteAliases: ["legendary description", "legendary-description", "legendary_description"] },
  { key: "mythicActions", title: "Mythic Actions", aliases: ["mythic actions", "mythic-actions", "mythic_actions"], propertyAliases: ["mythic actions", "mythic-actions", "mythic_actions"], noteAliases: ["mythic description", "mythic-description", "mythic_description"] },
  { key: "lairActions", title: "Lair Actions", aliases: ["lair actions", "lair-actions", "lair_actions"], propertyAliases: ["lair actions", "lair-actions", "lair_actions"], noteAliases: ["lair description", "lair-description", "lair_description"] },
];
const MONSTER_ROOT_ALIASES = ["Statblock"];

/**
 * Builds the structured monster model from a Logseq page.
 *
 * Prerequisite: the shared renderer core must be configured before this runs.
 */
export async function buildModel(pageName) {
  const context = await buildPageContext(pageName, { rootAliases: MONSTER_ROOT_ALIASES });
  if (!context) return { error: `No page named "${pageName}" was found.` };
  if (context.error) return { error: context.error };

  const { canonicalName, blocks, propertyMap } = context;
  const savesMap = parseSaveMap(getProperty(propertyMap, ["saves", "saving throws", "saving-throws"]));
  const sections = collectSections(blocks, propertyMap, MONSTER_SECTION_DEFINITIONS, {
    topLevelOnly: true,
    allowPropertyFallback: false,
  });
  const name = getProperty(propertyMap, ["statblock name", "statblock-name", "statblock_name"]) || canonicalName;
  const size = getProperty(propertyMap, ["size"]);
  const type = getProperty(propertyMap, ["type"]);
  const alignment = getProperty(propertyMap, ["alignment"]);

  const summaryValues = {
    armorClass: getProperty(propertyMap, ["ac", "armor class", "armor-class"]),
    initiative: getProperty(propertyMap, ["initiative"]),
    hitPoints: getProperty(propertyMap, ["hp", "hit points", "hit-points"]),
    speed: getProperty(propertyMap, ["speed"]),
  };

  const detailValues = Object.fromEntries(
    MONSTER_LAYOUT.detailRows.map((detail) => [detail.key, getProperty(propertyMap, detail.aliases)]),
  );

  const abilities = Object.keys(MONSTER_LAYOUT.abilityNames).map((key) => {
    const raw = getProperty(propertyMap, [key, MONSTER_LAYOUT.abilityNames[key]]);
    const score = parseNumericModifier(raw);
    const modifier = getAbilityModifier(raw);
    const save = savesMap.has(key) ? savesMap.get(key) : modifier;
    return { key, score, modifier: formatModifier(modifier), save: formatModifier(save) };
  });

  const groupedAbilityTables = MONSTER_LAYOUT.abilityTableGroups.map((group) =>
    renderAbilityTable(group.map((key) => abilities.find((ability) => ability.key === key)), MONSTER_LAYOUT.abilityNames),
  );

  const sectionsHtml = {};
  for (const definition of MONSTER_SECTION_DEFINITIONS) {
    const section = sections.get(definition.key);
    if (!section) continue;
    const mode = definition.key === "spells" ? "spelllist" : "trait";
    const entries = await enrichCreatureEntries(section.entries, mode);
    const html = renderCreatureSection(section, entries);
    if (html.trim()) sectionsHtml[definition.key] = html;
  }

  const source = getProperty(propertyMap, ["source"]);
  const sourcePage = getProperty(propertyMap, ["source page", "source-page", "source_page"]);

  return {
    type: "creature",
    canonicalName,
    name,
    meta: [size, type, alignment].filter(Boolean).join(", "),
    summaryValues,
    detailValues,
    groupedAbilityTables,
    sectionsHtml,
    sourceHtml: renderSource(source, sourcePage),
  };
}

/**
 * Renders the final monster card layout.
 */
export function render(model) {
  if (model.error) return `<div class="statblocks-slot"><div class="statblocks-error">${escapeHtml(model.error)}</div></div>`;

  const summaryHtml = MONSTER_LAYOUT.summaryRows
    .map((row) => renderSummaryRow(row.label, renderTokenizedText(model.summaryValues[row.key])))
    .join("");
  const detailHtml = MONSTER_LAYOUT.detailRows
    .map((detail) => renderSummaryRow(detail.label, renderTokenizedText(model.detailValues[detail.key])))
    .join("");
  const leftSectionsHtml = MONSTER_LAYOUT.leftColumnSections.map((key) => model.sectionsHtml[key] || "").filter(Boolean).join("");
  const rightSectionsHtml = MONSTER_LAYOUT.rightColumnSections.map((key) => model.sectionsHtml[key] || "").filter(Boolean).join("");
  const abilitiesHtml = model.groupedAbilityTables.join("");

  return `<div class="statblocks-slot"><article class="statblocks-card"><div class="statblocks-inner"><header class="statblocks-header"><button type="button" class="statblocks-title-link" data-page="${escapeAttr(model.canonicalName)}" data-on-click="openPage">${escapeHtml(model.name)}</button>${model.meta ? `<div class="statblocks-meta">${escapeHtml(model.meta)}</div>` : ""}</header><div class="statblocks-rule"></div><div class="statblocks-body"><div class="statblocks-column statblocks-left">${summaryHtml}<div class="statblocks-abilities">${abilitiesHtml}</div>${detailHtml}${leftSectionsHtml}${model.sourceHtml}</div><div class="statblocks-column statblocks-right">${rightSectionsHtml}</div></div></div></article></div>`;
}

/**
 * Inserts the standard monster authoring template below the current block.
 */
export async function insertStarterBlocks() {
  await insertStarterTemplate({
    rootHeading: "Statblock",
    starterBlocks: [
      "statblock-name:: Creature Name",
      "size:: Medium",
      "type:: humanoid",
      "alignment:: neutral",
      "ac:: 15",
      "initiative:: +2 (12)",
      "hp:: 22 (5d8)",
      "speed:: 30 ft.",
      "str:: 10",
      "dex:: 14",
      "con:: 12",
      "int:: 10",
      "wis:: 11",
      "cha:: 10",
      "saves:: Dex +4, Wis +2",
      "skills:: Perception +2",
      "senses:: passive Perception 12",
      "languages:: Common",
      "challenge:: 1 (XP 200; PB +2)",
      "source:: [[Monster Manual]]",
    ],
    sections: [
      { heading: "Traits", example: "Amphibious. The creature can breathe air and water." },
      { heading: "Spells", example: "At will: [[Light]], [[Mage Hand]]" },
      { heading: "Actions", example: "Bite. Melee Attack Roll: +5, reach 5 ft. Hit: 8 (1d10 + 3) piercing damage." },
      { heading: "Reactions", example: "Parry. The creature adds 2 to its AC against one melee attack that would hit it." },
      { heading: "Legendary Actions", example: "Attack. The creature makes one [[Bite]] attack." },
    ],
    macro: "{{renderer :statblocks}}",
  });
}

export const monsterRenderer = {
  type: "creature",
  macroNames: ["statblock", "statblocks"],
  rendererMacro: "{{renderer :statblocks}}",
  commands: {
    slashRendererLabel: "Insert statblock renderer",
    slashStarterLabel: "Insert creature statblock starter",
    paletteRenderer: { key: "statblocks-insert-renderer", label: "Statblocks: Insert creature renderer macro" },
    paletteStarter: { key: "statblocks-insert-creature-starter", label: "Statblocks: Insert creature starter blocks" },
  },
  buildModel,
  render,
  insertStarterBlocks,
};
