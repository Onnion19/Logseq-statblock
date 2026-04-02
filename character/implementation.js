import { CHARACTER_LAYOUT } from "./layout.js";
import { collectSections, escapeAttr, escapeHtml, extractImageSource, getProperty } from "../shared/utils.js";
import {
  buildPageContext,
  enrichTextEntries,
  insertStarterTemplate,
  renderFieldBlock,
  renderSource,
  renderTextSection,
} from "../shared/renderer-core.js";

const CHARACTER_SECTION_DEFINITIONS = [
  { key: "personality", title: "Personality", aliases: ["personality"], propertyAliases: ["personality"] },
  { key: "roleplayTips", title: "Roleplay Tips", aliases: ["roleplay tips", "roleplay-tips", "roleplay_tips"], propertyAliases: ["roleplay tips", "roleplay-tips", "roleplay_tips"] },
  { key: "family", title: "Family", aliases: ["family"], propertyAliases: ["family"] },
  { key: "backstory", title: "Backstory", aliases: ["backstory"], propertyAliases: ["backstory"] },
  { key: "motivations", title: "Motivations", aliases: ["motivations", "motivation"], propertyAliases: ["motivations", "motivation"] },
  { key: "secrets", title: "Secrets", aliases: ["secrets", "secret"], propertyAliases: ["secrets", "secret"] },
];
const CHARACTER_ROOT_ALIASES = ["Character Info"];

/**
 * Builds the ordered character field map from the scoped Attributes block.
 */
function buildFieldValues(propertyMap) {
  return {
    race: getProperty(propertyMap, ["race"]),
    age: getProperty(propertyMap, ["age"]),
    classes: getProperty(propertyMap, ["classes", "class", "character classes", "character-class", "character class"]),
    profession: getProperty(propertyMap, ["profession", "job", "occupation"]),
    friendWith: getProperty(propertyMap, ["friend-with", "friend with", "friends-with", "friends with"]),
    enemyWith: getProperty(propertyMap, ["enemy-with", "enemy with", "enemies-with", "enemies with"]),
  };
}

/**
 * Builds the shared NPC character model from a Logseq page.
 *
 * Prerequisite: the shared renderer core must be configured before this runs.
 */
export async function buildModel(pageName) {
  const context = await buildPageContext(pageName, { rootAliases: CHARACTER_ROOT_ALIASES });
  if (!context) return { error: `No page named "${pageName}" was found.` };
  if (context.error) return { error: context.error };

  const { canonicalName, blocks, propertyMap } = context;
  const name = getProperty(propertyMap, ["character-name", "character name", "npc-name", "npc name"]) || canonicalName;
  const imageSrc = extractImageSource(getProperty(propertyMap, ["image", "image-url", "image url", "portrait", "portrait-url", "portrait url", "art", "artwork"]));
  const fieldValues = buildFieldValues(propertyMap);
  const sections = collectSections(blocks, propertyMap, CHARACTER_SECTION_DEFINITIONS, {
    topLevelOnly: true,
    allowPropertyFallback: false,
  });
  const sectionsHtml = {};

  for (const definition of CHARACTER_SECTION_DEFINITIONS) {
    const section = sections.get(definition.key);
    if (!section) continue;
    const entries = await enrichTextEntries(section.entries);
    const html = renderTextSection(section, entries, {
      classPrefix: "characterblocks",
      sectionClassName: definition.key === "backstory" ? "characterblocks-section-backstory" : "",
      bodyClassName: definition.key === "backstory" ? "characterblocks-section-body-clamped" : "",
    });
    if (html.trim()) sectionsHtml[definition.key] = html;
  }

  const source = getProperty(propertyMap, ["source"]);
  const sourcePage = getProperty(propertyMap, ["source page", "source-page", "source_page"]);

  return {
    type: "character",
    canonicalName,
    name,
    imageSrc,
    fieldValues,
    sectionsHtml,
    sourceHtml: renderSource(source, sourcePage),
  };
}

/**
 * Renders either the full or compact character card from one shared model.
 */
function renderCharacterCard(model, layout, options = {}) {
  const { variantClass = "", showImage = false } = options;
  const fieldsHtml = layout.fieldOrder
    .map((field) => renderFieldBlock("characterblocks", { label: field.label, value: model.fieldValues[field.key] }))
    .filter(Boolean)
    .join("");
  const sectionsHtml = layout.sectionOrder.map((key) => model.sectionsHtml[key] || "").filter(Boolean).join("");
  const cardClass = ["statblocks-card", "characterblocks-card", variantClass].filter(Boolean).join(" ");
  const imageHtml = showImage && model.imageSrc
    ? `<figure class="characterblocks-media"><img class="characterblocks-portrait" src="${escapeAttr(model.imageSrc)}" alt="${escapeAttr(model.name)}"></figure>`
    : "";

  return `<div class="statblocks-slot characterblocks-slot"><article class="${cardClass}"><div class="statblocks-inner characterblocks-inner"><header class="characterblocks-header"><button type="button" class="characterblocks-title" data-page="${escapeAttr(model.canonicalName)}" data-on-click="openPage">${escapeHtml(model.name)}</button></header>${imageHtml}<div class="characterblocks-rule"></div>${fieldsHtml ? `<section class="characterblocks-grid">${fieldsHtml}</section>` : ""}${sectionsHtml}${model.sourceHtml ? `<div class="characterblocks-source">${model.sourceHtml}</div>` : ""}</div></article></div>`;
}

/**
 * Renders the full NPC character card.
 */
export function renderFull(model) {
  if (model.error) return `<div class="statblocks-slot"><div class="statblocks-error">${escapeHtml(model.error)}</div></div>`;
  return renderCharacterCard(model, CHARACTER_LAYOUT.fullLayout, { showImage: true });
}

/**
 * Renders the compact NPC character card.
 */
export function renderCompact(model) {
  if (model.error) return `<div class="statblocks-slot"><div class="statblocks-error">${escapeHtml(model.error)}</div></div>`;
  return renderCharacterCard(model, CHARACTER_LAYOUT.compactLayout, { variantClass: "characterblocks-card-compact" });
}

/**
 * Inserts the standard NPC authoring template below the current block.
 */
export async function insertStarterBlocks() {
  await insertStarterTemplate({
    rootHeading: "Character Info",
    starterBlocks: [
      "character-name:: Captain Elira Voss",
      "image:: ../assets/captain-elira-voss.png",
      "race:: Human",
      "age:: 43",
      "classes:: [[Fighter]] 4, [[Rogue]] 2",
      "profession:: Harbor master and former privateer",
      "friend-with:: [[Quartermaster Iven]], [[Temple of the Tide]]",
      "enemy-with:: [[House Marris]], [[Captain Sorn]]",
      "source:: [[Campaign Notes]]",
    ],
    sections: [
      { heading: "Personality", example: "Measured, sharp-eyed, and never fully off duty. Elira speaks in clipped practical sentences until someone earns her trust." },
      { heading: "Roleplay Tips", example: "Keep eye contact brief but intentional. Ask practical questions first, then reveal concern through small acts rather than emotional speeches." },
      { heading: "Family", example: "Widowed. Her younger brother still serves aboard a navy ship she no longer trusts." },
      { heading: "Backstory", example: "Elira spent two decades protecting merchant routes before exposing a smuggling scheme tied to local nobility. She left the navy quietly and now keeps the harbor running while building a private list of debts to settle." },
      { heading: "Motivations", example: "Keep the port stable, protect honest sailors, and gather enough proof to bring down [[House Marris]]." },
      { heading: "Secrets", example: "She still carries letters proving who financed the raids she was blamed for, but she has not shown them to anyone yet." },
    ],
    macro: "{{renderer :characterblocks}}",
  });
}

export const characterRenderer = {
  type: "character",
  macroNames: ["characterblock", "characterblocks"],
  rendererMacro: "{{renderer :characterblocks}}",
  commands: {
    slashRendererLabel: "Insert character card renderer",
    slashStarterLabel: "Insert character card starter",
    paletteRenderer: { key: "statblocks-insert-character-renderer", label: "Statblocks: Insert character renderer macro" },
    paletteStarter: { key: "statblocks-insert-character-starter", label: "Statblocks: Insert character starter blocks" },
  },
  buildModel,
  render: renderFull,
  insertStarterBlocks,
};

export const characterCompactRenderer = {
  type: "character-compact",
  macroNames: ["characterblock-compact", "characterblocks-compact"],
  rendererMacro: "{{renderer :characterblocks-compact}}",
  commands: {
    slashRendererLabel: "Insert compact character card renderer",
    paletteRenderer: { key: "statblocks-insert-character-compact-renderer", label: "Statblocks: Insert compact character renderer macro" },
  },
  buildModel,
  render: renderCompact,
  insertStarterBlocks,
};

