import { SPELL_LAYOUT } from "./layout.js";
import { collectSections, escapeAttr, escapeHtml, getProperty } from "../shared/utils.js";
import {
  buildPageContext,
  buildRangeArea,
  buildSpellDuration,
  buildSpellValue,
  enrichTextEntries,
  insertStarterTemplate,
  renderFieldBlock,
  renderSource,
  renderTextSection,
} from "../shared/renderer-core.js";

const SPELL_SECTION_DEFINITIONS = [
  { key: "description", title: "Description", aliases: ["description"], propertyAliases: ["description", "desc"] },
  { key: "atHigherLevels", title: "At Higher Levels", aliases: ["at higher levels", "higher levels", "at-higher-levels", "higher-levels"], propertyAliases: ["at higher levels", "higher levels", "at-higher-levels", "higher-levels"] },
  { key: "classes", title: "Classes", aliases: ["classes"], propertyAliases: ["classes"] },
  { key: "notes", title: "Notes", aliases: ["notes"], propertyAliases: ["notes"] },
];
const SPELL_ROOT_ALIASES = ["Spell Block"];

/**
 * Builds the ordered spell field map from the scoped Attributes block.
 */
function buildFieldValues(propertyMap) {
  const level = getProperty(propertyMap, ["level"]);
  const ritual = getProperty(propertyMap, ["ritual"]);
  const concentration = getProperty(propertyMap, ["concentration"]);
  const castingTime = getProperty(propertyMap, ["casting-time", "casting time"]);
  const range = getProperty(propertyMap, ["range"]);
  const area = getProperty(propertyMap, ["area"]);
  const components = getProperty(propertyMap, ["components"]);
  const duration = getProperty(propertyMap, ["duration"]);
  const school = getProperty(propertyMap, ["school"]);
  const attackSave = getProperty(propertyMap, ["attack-save", "attack save"]);
  const damage = getProperty(propertyMap, ["damage"]);

  return {
    level: buildSpellValue(level, ritual ? [`(${ritual})`] : []),
    castingTime,
    rangeArea: buildRangeArea(range, area),
    components,
    duration: buildSpellDuration(duration, concentration),
    school,
    attackSave,
    damage,
  };
}

/**
 * Builds the structured spell card model from a Logseq page.
 *
 * Prerequisite: the shared renderer core must be configured before this runs.
 */
export async function buildModel(pageName) {
  const context = await buildPageContext(pageName, { rootAliases: SPELL_ROOT_ALIASES });
  if (!context) return { error: `No page named "${pageName}" was found.` };
  if (context.error) return { error: context.error };

  const { canonicalName, blocks, propertyMap } = context;
  const name = getProperty(propertyMap, ["spell-name", "spell name"]) || canonicalName;
  const fieldValues = buildFieldValues(propertyMap);
  const sections = collectSections(blocks, propertyMap, SPELL_SECTION_DEFINITIONS, {
    topLevelOnly: true,
    allowPropertyFallback: false,
  });
  const sectionsHtml = {};

  for (const definition of SPELL_SECTION_DEFINITIONS) {
    const section = sections.get(definition.key);
    if (!section) continue;
    const entries = await enrichTextEntries(section.entries);
    const html = renderTextSection(section, entries, {
      classPrefix: "spellblocks",
      hideTitle: false,
    });
    if (html.trim()) sectionsHtml[definition.key] = html;
  }

  const source = getProperty(propertyMap, ["source"]);
  const sourcePage = getProperty(propertyMap, ["source page", "source-page", "source_page"]);

  return {
    type: "spell",
    canonicalName,
    name,
    fieldValues,
    sectionsHtml,
    sourceHtml: renderSource(source, sourcePage),
  };
}

/**
 * Renders the final spell card layout.
 */
export function render(model) {
  if (model.error) return `<div class="statblocks-slot"><div class="statblocks-error">${escapeHtml(model.error)}</div></div>`;

  const fieldsHtml = SPELL_LAYOUT.fieldOrder
    .map((field) => renderFieldBlock("spellblocks", { label: field.label, value: model.fieldValues[field.key] }))
    .filter(Boolean)
    .join("");
  const descriptionHtml = model.sectionsHtml.description || "";
  const secondarySectionsHtml = SPELL_LAYOUT.sectionOrder
    .filter((key) => key !== "description")
    .map((key) => model.sectionsHtml[key] || "")
    .filter(Boolean)
    .join("");

  return `<div class="statblocks-slot spellblocks-slot"><article class="statblocks-card spellblocks-card"><div class="statblocks-inner spellblocks-inner"><header class="spellblocks-header"><button type="button" class="spellblocks-title" data-page="${escapeAttr(model.canonicalName)}" data-on-click="openPage">${escapeHtml(model.name)}</button></header><div class="spellblocks-rule"></div><section class="spellblocks-grid">${fieldsHtml}</section>${descriptionHtml}${secondarySectionsHtml}${model.sourceHtml ? `<div class="spellblocks-source">${model.sourceHtml}</div>` : ""}</div></article></div>`;
}

/**
 * Inserts the standard spell authoring template below the current block.
 */
export async function insertStarterBlocks() {
  await insertStarterTemplate({
    rootHeading: "Spell Block",
    starterBlocks: [
      "spell-name:: Fireball",
      "level:: 3rd",
      "casting-time:: 1 action",
      "range:: 150 ft.",
      "area:: 20-ft. radius sphere",
      "components:: V, S, M (a tiny ball of bat guano and sulfur)",
      "duration:: Instantaneous",
      "school:: Evocation",
      "attack-save:: DEX save",
      "damage:: 8d6 fire",
      "source:: [[Player's Handbook]]",
    ],
    sections: [
      { heading: "Description", example: "A bright streak flashes from your pointing finger to a point you choose within range and blossoms with a low roar into an explosion of flame." },
      { heading: "At Higher Levels", example: "When you cast this spell using a spell slot of 4th level or higher, the damage increases by 1d6 for each slot level above 3rd." },
      { heading: "Classes", example: "[[Sorcerer]], [[Wizard]]" },
      { heading: "Notes", example: "Open flames can ignite unattended flammable objects in the area." },
    ],
    macro: "{{renderer :spellblocks}}",
  });
}

export const spellRenderer = {
  type: "spell",
  macroNames: ["spellblock", "spellblocks"],
  rendererMacro: "{{renderer :spellblocks}}",
  commands: {
    slashRendererLabel: "Insert spellblock renderer",
    slashStarterLabel: "Insert spellblock starter",
    paletteRenderer: { key: "statblocks-insert-spell-renderer", label: "Statblocks: Insert spell renderer macro" },
    paletteStarter: { key: "statblocks-insert-spell-starter", label: "Statblocks: Insert spell starter blocks" },
  },
  buildModel,
  render,
  insertStarterBlocks,
};


