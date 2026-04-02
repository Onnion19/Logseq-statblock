import { TEMPLATE_LAYOUT } from "./layout.js";
import { collectSections, escapeAttr, escapeHtml, getProperty } from "../shared/utils.js";
import {
  buildPageContext,
  enrichTextEntries,
  insertStarterTemplate,
  renderFieldBlock,
  renderSource,
  renderTextSection,
} from "../shared/renderer-core.js";

/**
 * Rename this to the required top-level root block for your new card type.
 *
 * Example:
 * - "Magic Item"
 * - "Location Card"
 * - "Faction Info"
 *
 * Prerequisite:
 * The authored Logseq page must contain a matching top-level block, and that
 * root block must have an `Attributes` child block.
 */
const TEMPLATE_ROOT_ALIASES = ["Template Card"];

/**
 * Define the user-authored prose sections this card supports.
 *
 * Notes:
 * - `key` is the internal identifier used during rendering.
 * - `title` is the visible section heading on the rendered card.
 * - `aliases` are the block names the parser will recognize under the root.
 * - `propertyAliases` are retained for API consistency, even though the current
 *   scoped format does not fall back to property parsing.
 */
const TEMPLATE_SECTION_DEFINITIONS = [
  { key: "description", title: "Description", aliases: ["description"], propertyAliases: ["description"] },
  { key: "notes", title: "Notes", aliases: ["notes"], propertyAliases: ["notes"] },
];

/**
 * Example authored page showing how this template maps Logseq markdown to code.
 *
 * Mapping guide:
 * - `TEMPLATE_ROOT_ALIASES` matches `- Template Card`
 * - `buildFieldValues(...)` reads the `field-*::` rows under `- Attributes`
 * - `TEMPLATE_SECTION_DEFINITIONS` matches `- Description` and `- Notes`
 * - `insertStarterBlocks()` recreates this same structure programmatically
 * - `templateRenderer.rendererMacro` matches the final `{{renderer ...}}` block
 */
export const TEMPLATE_MARKDOWN_EXAMPLE = String.raw`- Template Card
  - Attributes
    - template-name:: Example Card
    - field-one:: First value
    - field-two:: Second value
    - field-three:: Third value
    - source:: [[Internal Notes]]
  - Description
    - Explain the most important authored content for this card type here.
  - Notes
    - Add any secondary notes, caveats, or reminders here.
- {{renderer :templateblocks}}`;

/**
 * Build the top metadata fields from the scoped `Attributes` block.
 *
 * Rename the keys here to match your card type. The returned object is the
 * single source of truth for values consumed by `TEMPLATE_LAYOUT.fieldOrder`.
 *
 * In `TEMPLATE_MARKDOWN_EXAMPLE`, this function is what maps:
 * - `field-one:: ...` -> `fieldOne`
 * - `field-two:: ...` -> `fieldTwo`
 * - `field-three:: ...` -> `fieldThree`
 */
function buildFieldValues(propertyMap) {
  return {
    fieldOne: getProperty(propertyMap, ["field-one", "field one"]),
    fieldTwo: getProperty(propertyMap, ["field-two", "field two"]),
    fieldThree: getProperty(propertyMap, ["field-three", "field three"]),
  };
}

/**
 * Build the normalized render model for this card type.
 *
 * Prerequisite:
 * `configureRendererCore(...)` must already have been called at plugin startup.
 *
 * Responsibilities:
 * - load the target page
 * - scope parsing to the named root block
 * - read `Attributes`
 * - read allowed sections
 * - return a plain model object that `render(...)` can consume
 *
 * In `TEMPLATE_MARKDOWN_EXAMPLE`, this function reads:
 * - the root `Template Card`
 * - the child `Attributes`
 * - the sibling sections `Description` and `Notes`
 */
export async function buildModel(pageName) {
  const context = await buildPageContext(pageName, { rootAliases: TEMPLATE_ROOT_ALIASES });
  if (!context) return { error: `No page named "${pageName}" was found.` };
  if (context.error) return { error: context.error };

  const { canonicalName, blocks, propertyMap } = context;
  const name = getProperty(propertyMap, ["template-name", "template name"]) || canonicalName;
  const fieldValues = buildFieldValues(propertyMap);
  const sections = collectSections(blocks, propertyMap, TEMPLATE_SECTION_DEFINITIONS, {
    topLevelOnly: true,
    allowPropertyFallback: false,
  });
  const sectionsHtml = {};

  for (const definition of TEMPLATE_SECTION_DEFINITIONS) {
    const section = sections.get(definition.key);
    if (!section) continue;

    const entries = await enrichTextEntries(section.entries);
    const html = renderTextSection(section, entries, {
      classPrefix: "templateblocks",
      hideTitle: false,
    });

    if (html.trim()) sectionsHtml[definition.key] = html;
  }

  const source = getProperty(propertyMap, ["source"]);
  const sourcePage = getProperty(propertyMap, ["source page", "source-page", "source_page"]);

  return {
    type: "template",
    canonicalName,
    name,
    fieldValues,
    sectionsHtml,
    sourceHtml: renderSource(source, sourcePage),
  };
}

/**
 * Render the final HTML card.
 *
 * Keep this function presentation-focused:
 * - do not fetch data here
 * - do not parse authored blocks here
 * - only convert an already-normalized model into HTML
 *
 * If your card type needs multiple variants, you can split this into
 * `renderFull(...)` and `renderCompact(...)` the same way the character card does.
 *
 * The rendered parts map back to `TEMPLATE_MARKDOWN_EXAMPLE` like this:
 * - title button <- `template-name:: Example Card`
 * - top grid <- `field-one::`, `field-two::`, `field-three::`
 * - lower sections <- `Description` and `Notes`
 */
export function render(model) {
  if (model.error) {
    return `<div class="statblocks-slot"><div class="statblocks-error">${escapeHtml(model.error)}</div></div>`;
  }

  const fieldsHtml = TEMPLATE_LAYOUT.fieldOrder
    .map((field) => renderFieldBlock("templateblocks", { label: field.label, value: model.fieldValues[field.key] }))
    .filter(Boolean)
    .join("");

  const sectionsHtml = TEMPLATE_LAYOUT.sectionOrder
    .map((key) => model.sectionsHtml[key] || "")
    .filter(Boolean)
    .join("");

  return `<div class="statblocks-slot templateblocks-slot"><article class="statblocks-card templateblocks-card"><div class="statblocks-inner templateblocks-inner"><header class="templateblocks-header"><button type="button" class="templateblocks-title" data-page="${escapeAttr(model.canonicalName)}" data-on-click="openPage">${escapeHtml(model.name)}</button></header><div class="templateblocks-rule"></div>${fieldsHtml ? `<section class="templateblocks-grid">${fieldsHtml}</section>` : ""}${sectionsHtml}${model.sourceHtml ? `<div class="templateblocks-source">${model.sourceHtml}</div>` : ""}</div></article></div>`;
}

/**
 * Insert a starter authoring scaffold for the new card type.
 *
 * Update:
 * - `rootHeading`
 * - starter fields inside `starterBlocks`
 * - supported prose sections
 * - the macro name
 *
 * This keeps authoring consistent with the parser contract:
 * `<Root> > Attributes + sections`
 *
 * Use `TEMPLATE_MARKDOWN_EXAMPLE` as the human-readable version of the same
 * structure this helper inserts automatically.
 */
export async function insertStarterBlocks() {
  await insertStarterTemplate({
    rootHeading: "Template Card",
    starterBlocks: [
      "template-name:: Example Card",
      "field-one:: First value",
      "field-two:: Second value",
      "field-three:: Third value",
      "source:: [[Internal Notes]]",
    ],
    sections: [
      { heading: "Description", example: "Explain the most important authored content for this card type here." },
      { heading: "Notes", example: "Add any secondary notes, caveats, or reminders here." },
    ],
    macro: "{{renderer :templateblocks}}",
  });
}

/**
 * Example renderer definition.
 *
 * Integration steps for a real new type:
 * 1. Rename this export.
 * 2. Rename `type`, `macroNames`, and `rendererMacro`.
 * 3. Add the renderer import to `index.js`.
 * 4. Add the renderer to the `renderers` array in `index.js`.
 * 5. Add matching CSS selectors in `styles.css`.
 * 6. Update `README.md` with the new authoring format and macro names.
 */
export const templateRenderer = {
  type: "template",
  macroNames: ["templateblock", "templateblocks"],
  rendererMacro: "{{renderer :templateblocks}}",
  commands: {
    slashRendererLabel: "Insert template renderer",
    slashStarterLabel: "Insert template starter",
    paletteRenderer: { key: "statblocks-insert-template-renderer", label: "Statblocks: Insert template renderer macro" },
    paletteStarter: { key: "statblocks-insert-template-starter", label: "Statblocks: Insert template starter blocks" },
  },
  buildModel,
  render,
  insertStarterBlocks,
};
