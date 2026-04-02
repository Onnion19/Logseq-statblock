import { WEAPON_LAYOUT } from "./layout.js";
import { collectSections, escapeAttr, escapeHtml, extractImageSource, getProperty } from "../shared/utils.js";
import {
  buildPageContext,
  buildSpellValue,
  enrichTextEntries,
  insertStarterTemplate,
  renderFieldBlock,
  renderSource,
  renderTextSection,
} from "../shared/renderer-core.js";

const WEAPON_SECTION_DEFINITIONS = [
  { key: "description", title: "Description", aliases: ["description"], propertyAliases: ["description", "desc"] },
  { key: "notes", title: "Notes", aliases: ["notes"], propertyAliases: ["notes"] },
];
const WEAPON_ROOT_ALIASES = ["Weapon Block"];

/**
 * Builds the ordered weapon field map from the scoped Attributes block.
 */
function buildFieldValues(propertyMap) {
  const weaponType = getProperty(propertyMap, ["weapon-type", "weapon type", "type"]);
  const attributes = getProperty(propertyMap, ["attributes", "attribute"]);
  const damage = getProperty(propertyMap, ["damage", "dice-damage", "dice damage", "weapon damage", "weapon-damage"]);
  const damageType = getProperty(propertyMap, ["damage-type", "damage type"]);
  const properties = getProperty(propertyMap, ["properties"]);
  const magicalEffects = getProperty(propertyMap, ["magical-effects", "magical effects", "effects", "special effects", "special-effects"]);
  const charges = getProperty(propertyMap, ["charges"]);
  const recharge = getProperty(propertyMap, ["recharge", "recovery"]);

  return {
    weaponType,
    attributes,
    damage: buildSpellValue(damage, damageType ? [damageType] : []),
    properties,
    magicalEffects,
    charges,
    recharge,
  };
}

/**
 * Builds the structured weapon card model from a Logseq page.
 *
 * Prerequisite: the shared renderer core must be configured before this runs.
 */
export async function buildModel(pageName) {
  const context = await buildPageContext(pageName, { rootAliases: WEAPON_ROOT_ALIASES });
  if (!context) return { error: `No page named "${pageName}" was found.` };
  if (context.error) return { error: context.error };

  const { canonicalName, blocks, propertyMap } = context;
  const name = getProperty(propertyMap, ["weapon-name", "weapon name", "item-name", "item name"]) || canonicalName;
  const imageSrc = extractImageSource(getProperty(propertyMap, ["image", "image-url", "image url", "art", "artwork"]));
  const fieldValues = buildFieldValues(propertyMap);
  const sections = collectSections(blocks, propertyMap, WEAPON_SECTION_DEFINITIONS, {
    topLevelOnly: true,
    allowPropertyFallback: false,
  });
  const sectionsHtml = {};

  for (const definition of WEAPON_SECTION_DEFINITIONS) {
    const section = sections.get(definition.key);
    if (!section) continue;
    const entries = await enrichTextEntries(section.entries);
    const html = renderTextSection(section, entries, {
      classPrefix: "weaponblocks",
      hideTitle: definition.key === "description",
    });
    if (html.trim()) sectionsHtml[definition.key] = html;
  }

  const source = getProperty(propertyMap, ["source"]);
  const sourcePage = getProperty(propertyMap, ["source page", "source-page", "source_page"]);

  return {
    type: "weapon",
    canonicalName,
    name,
    imageSrc,
    fieldValues,
    sectionsHtml,
    sourceHtml: renderSource(source, sourcePage),
  };
}

/**
 * Renders the final weapon card layout, including optional artwork.
 */
export function render(model) {
  if (model.error) return `<div class="statblocks-slot"><div class="statblocks-error">${escapeHtml(model.error)}</div></div>`;

  const fieldsHtml = WEAPON_LAYOUT.fieldOrder
    .map((field) => renderFieldBlock("weaponblocks", { label: field.label, value: model.fieldValues[field.key] }))
    .filter(Boolean)
    .join("");
  const descriptionHtml = model.sectionsHtml.description || "";
  const secondarySectionsHtml = WEAPON_LAYOUT.sectionOrder
    .filter((key) => key !== "description")
    .map((key) => model.sectionsHtml[key] || "")
    .filter(Boolean)
    .join("");
  const imageHtml = model.imageSrc
    ? `<figure class="weaponblocks-media"><img class="weaponblocks-image" src="${escapeAttr(model.imageSrc)}" alt="${escapeAttr(model.name)}"></figure>`
    : "";

  return `<div class="statblocks-slot weaponblocks-slot"><article class="statblocks-card weaponblocks-card"><div class="statblocks-inner weaponblocks-inner"><header class="weaponblocks-header"><button type="button" class="weaponblocks-title" data-page="${escapeAttr(model.canonicalName)}" data-on-click="openPage">${escapeHtml(model.name)}</button></header>${WEAPON_LAYOUT.mediaPlacement === "afterHeader" ? imageHtml : ""}<div class="weaponblocks-rule"></div><section class="weaponblocks-grid">${fieldsHtml}</section>${descriptionHtml}${secondarySectionsHtml}${model.sourceHtml ? `<div class="weaponblocks-source">${model.sourceHtml}</div>` : ""}</div></article></div>`;
}

/**
 * Inserts the standard weapon authoring template below the current block.
 */
export async function insertStarterBlocks() {
  await insertStarterTemplate({
    rootHeading: "Weapon Block",
    starterBlocks: [
      "weapon-name:: Emberfang Blade",
      "image:: ../assets/emberfang-blade.png",
      "weapon-type:: Martial melee weapon",
      "attribute:: STR, DEX",
      "damage:: 1d8",
      "damage-type:: slashing",
      "properties:: versatile (1d10), finesse",
      "magical-effects:: Spend 1 charge to deal an extra 2d6 [[Fire]] damage on hit.",
      "charges:: 3",
      "recharge:: Regains all charges on a long rest.",
      "source:: [[Dungeon Master's Guide]]",
    ],
    sections: [
      { heading: "Description", example: "A blackened steel sword etched with ember-red runes. The blade is warm to the touch even when sheathed." },
      { heading: "Notes", example: "The magical flare does not recharge until the weapon finishes a long rest with at least 1 charge remaining." },
    ],
    macro: "{{renderer :weaponblocks}}",
  });
}

export const weaponRenderer = {
  type: "weapon",
  macroNames: ["weaponblock", "weaponblocks"],
  rendererMacro: "{{renderer :weaponblocks}}",
  commands: {
    slashRendererLabel: "Insert weaponblock renderer",
    slashStarterLabel: "Insert weaponblock starter",
    paletteRenderer: { key: "statblocks-insert-weapon-renderer", label: "Statblocks: Insert weapon renderer macro" },
    paletteStarter: { key: "statblocks-insert-weapon-starter", label: "Statblocks: Insert weapon starter blocks" },
  },
  buildModel,
  render,
  insertStarterBlocks,
};

