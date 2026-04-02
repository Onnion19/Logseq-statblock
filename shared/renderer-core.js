import {
  buildPropertyMap,
  buildPropertyMapFromBlocks,
  escapeAttr,
  escapeHtml,
  extractAliasesFromPage,
  findChildBlock,
  findTopLevelBlock,
  getBlockChildren,
  getBlockText,
  normalizeKey,
  splitNameAndBody,
  walkBlocks,
} from "./utils.js";

const STYLES_SLOT_HELPERS = [
  ".lsp-hook-ui-slot .statblocks-slot { width: 100%; }",
  ".block-content-inner .statblocks-slot { width: 100%; }",
].join("\n");

let logseqApi = null;
let pageIndexPromise = null;

/**
 * Stores the Logseq API instance used by the shared renderer helpers.
 */
export function configureRendererCore(api) {
  logseqApi = api;
}

/**
 * Ensures the shared renderer core has been configured before use.
 *
 * Prerequisite: `configureRendererCore` must have been called during plugin startup.
 */
function requireLogseqApi() {
  if (!logseqApi) throw new Error("Renderer core not configured with Logseq API.");
  return logseqApi;
}

/**
 * Loads the shared stylesheet and injects the slot helper rules.
 *
 * Prerequisite: `configureRendererCore` must be called before this runs.
 */
export async function loadSharedStyles(stylesPath = "./styles.css") {
  const api = requireLogseqApi();
  const response = await fetch(stylesPath);
  if (!response.ok) throw new Error(`Could not load ${stylesPath} (${response.status})`);
  const css = await response.text();
  api.provideStyle(`${STYLES_SLOT_HELPERS}\n${css}`);
}

/**
 * Clears cached page-reference data after graph changes.
 */
export function clearRendererCaches() {
  pageIndexPromise = null;
}

/**
 * Builds a canonical page-name index for exact and alias-based link resolution.
 *
 * Prerequisite: `configureRendererCore` must be called before this runs.
 */
export async function buildPageIndex(force = false) {
  const api = requireLogseqApi();
  if (pageIndexPromise && !force) return pageIndexPromise;

  pageIndexPromise = (async () => {
    const index = new Map();
    const pages = await api.Editor.getAllPages();
    for (const page of pages || []) {
      const canonical = page?.originalName || page?.name || page?.title;
      if (!canonical) continue;
      index.set(normalizeKey(canonical), canonical);
      for (const alias of extractAliasesFromPage(page)) index.set(normalizeKey(alias), canonical);
    }
    return index;
  })();

  return pageIndexPromise;
}

/**
 * Resolves a free-form page reference against page names and aliases.
 *
 * Prerequisite: `configureRendererCore` must be called before this runs.
 */
export async function resolvePageReference(reference) {
  const api = requireLogseqApi();
  const clean = String(reference || "").trim();
  if (!clean) return "";

  const normalized = normalizeKey(clean);
  if (!normalized) return "";

  const directPage = await api.Editor.getPage(clean);
  const directCanonical = directPage?.originalName || directPage?.name || directPage?.title || "";
  if (directCanonical) {
    if (pageIndexPromise) (await pageIndexPromise).set(normalized, directCanonical);
    return directCanonical;
  }

  const index = await buildPageIndex();
  return index.get(normalized) || "";
}

/**
 * Renders an internal Logseq page link as a clickable button.
 */
export function renderInternalLink(pageName, label, options = {}) {
  const { className = "" } = options;
  const classes = ["statblocks-link", className].filter(Boolean).join(" ");
  return `<button type="button" class="${classes}" data-page="${escapeAttr(pageName)}" data-on-click="openPage">${escapeHtml(label)}</button>`;
}

/**
 * Renders a normal external anchor.
 */
export function renderExternalLink(href, label) {
  return `<a class="statblocks-external-link" href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
}

/**
 * Tokenizes internal and external links in authored text.
 */
export function renderTokenizedText(text, options = {}) {
  const source = String(text || "");
  const pattern = /(\[\[[^[\]]+\]\]|\[[^\]]+\]\([^)]+\)|https?:\/\/[^\s<]+)/g;
  let result = "";
  let lastIndex = 0;
  let match = pattern.exec(source);

  while (match) {
    result += escapeHtml(source.slice(lastIndex, match.index));
    const token = match[0];

    if (token.startsWith("[[")) {
      const inner = token.slice(2, -2);
      const parts = inner.split("|");
      const pageName = (parts[0] || "").trim();
      const label = (parts[1] || parts[0] || "").trim();
      result += pageName ? renderInternalLink(pageName, label, options) : escapeHtml(token);
    } else if (token.startsWith("[")) {
      const mdMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (mdMatch) {
        const label = mdMatch[1].trim();
        const target = mdMatch[2].trim();
        result += /^https?:\/\//i.test(target) ? renderExternalLink(target, label) : renderInternalLink(target, label, options);
      } else {
        result += escapeHtml(token);
      }
    } else {
      result += renderExternalLink(token, token);
    }

    lastIndex = match.index + token.length;
    match = pattern.exec(source);
  }

  result += escapeHtml(source.slice(lastIndex));
  return result.replace(/\n/g, "<br>");
}

/**
 * Auto-links comma-separated spell references when the author did not write explicit links.
 *
 * Prerequisite: `configureRendererCore` must be called before this runs.
 */
export async function renderSpellReferenceList(text, options = {}) {
  const source = String(text || "");
  if (!source.trim()) return "";
  if (/\[\[|\]\(|https?:\/\//i.test(source)) return renderTokenizedText(source, options);

  const parts = source.split(/(,\s*)/);
  const rendered = [];
  for (const part of parts) {
    if (/^,\s*$/.test(part)) {
      rendered.push(escapeHtml(part));
      continue;
    }

    const leading = part.match(/^\s*/)?.[0] || "";
    const trailing = part.match(/\s*$/)?.[0] || "";
    let core = part.trim();
    if (!core) {
      rendered.push(escapeHtml(part));
      continue;
    }

    let suffix = "";
    const suffixMatch = core.match(/^(.*?)(\s*\([^)]*\)|\*+)$/);
    if (suffixMatch) {
      core = suffixMatch[1].trim();
      suffix = suffixMatch[2];
    }

    const pageName = await resolvePageReference(core);
    rendered.push(pageName ? `${escapeHtml(leading)}${renderInternalLink(pageName, core, options)}${escapeHtml(suffix + trailing)}` : escapeHtml(part));
  }

  return rendered.join("").replace(/\n/g, "<br>");
}

/**
 * Recursively renders nested authored list items.
 */
export function renderNestedList(children, options = {}) {
  const items = [];
  for (const child of children || []) {
    const text = getBlockText(child);
    if (!text) continue;
    items.push(`<li>${renderTokenizedText(text, options)}${renderNestedList(getBlockChildren(child), options)}</li>`);
  }
  return items.length ? `<ul class="statblocks-nested-list">${items.join("")}</ul>` : "";
}

/**
 * Enriches monster entries, optionally auto-linking spell lists and named traits/actions.
 *
 * Prerequisite: `configureRendererCore` must be called before spell-list auto-linking runs.
 */
export async function enrichCreatureEntries(entries, mode = "trait") {
  const output = [];
  for (const entry of entries || []) {
    const text = String(entry?.text || "").trim();
    if (!text && !(entry?.children || []).length) continue;

    if (mode === "text") {
      output.push({
        name: "",
        linkedNamePage: "",
        bodyHtml: renderTokenizedText(text),
        nestedHtml: renderNestedList(entry.children),
      });
      continue;
    }

    const parsed = splitNameAndBody(text);
    const entryName = parsed.name;
    const entryBody = parsed.name ? parsed.body : text;
    let linkedNamePage = "";

    if (entryName && !/\[\[|\]\(/.test(entryName)) linkedNamePage = await resolvePageReference(entryName);

    output.push({
      name: entryName,
      linkedNamePage,
      bodyHtml: mode === "spelllist" ? await renderSpellReferenceList(entryBody) : renderTokenizedText(entryBody),
      nestedHtml: renderNestedList(entry.children),
    });
  }

  return output;
}

/**
 * Enriches plain text sections used by spell, weapon, and character cards.
 */
export async function enrichTextEntries(entries) {
  const output = [];
  for (const entry of entries || []) {
    const text = String(entry?.text || "").trim();
    if (!text && !(entry?.children || []).length) continue;
    output.push({ bodyHtml: renderTokenizedText(text), nestedHtml: renderNestedList(entry.children) });
  }
  return output;
}

/**
 * Renders creature sections where entry names can be emphasized separately from the body.
 */
export function renderCreatureSection(section, entries) {
  if (!section && !entries.length) return "";
  const note = section.note ? `<div class="statblocks-section-note">${renderTokenizedText(section.note)}</div>` : "";
  const body = entries
    .map((entry) => {
      const nameHtml = entry.name
        ? `<span class="statblocks-entry-name">${entry.linkedNamePage ? renderInternalLink(entry.linkedNamePage, entry.name) : renderTokenizedText(entry.name)}</span>. `
        : "";
      return `<div class="statblocks-entry">${nameHtml}${entry.bodyHtml}${entry.nestedHtml}</div>`;
    })
    .join("");

  return `<section class="statblocks-section"><div class="statblocks-section-title">${escapeHtml(section.title)}</div>${note}${body}</section>`;
}

/**
 * Renders generic text sections for spell and weapon cards.
 */
export function renderTextSection(section, entries, options = {}) {
  const { classPrefix, hideTitle = false, sectionClassName = "", bodyClassName = "" } = options;
  if (!entries.length && !section?.note) return "";

  const noteClass = `${classPrefix}-section-note`;
  const titleClass = `${classPrefix}-section-title`;
  const entryClass = `${classPrefix}-entry`;
  const sectionClass = `${classPrefix}-section`;
  const note = section?.note ? `<div class="${noteClass}">${renderTokenizedText(section.note)}</div>` : "";
  const title = hideTitle ? "" : `<div class="${titleClass}">${escapeHtml(section.title)}</div>`;
  const body = entries.map((entry) => `<div class="${entryClass}">${entry.bodyHtml}${entry.nestedHtml}</div>`).join("");
  const wrappedBody = bodyClassName ? `<div class="${bodyClassName}">${body}</div>` : body;
  const sectionClasses = [sectionClass, sectionClassName].filter(Boolean).join(" ");

  return `<section class="${sectionClasses}">${title}${note}${wrappedBody}</section>`;
}

/**
 * Renders a labeled summary row.
 */
export function renderSummaryRow(label, valueHtml) {
  if (!valueHtml) return "";
  return `<div class="statblocks-summary-row"><span class="statblocks-label">${escapeHtml(label)}</span> ${valueHtml}</div>`;
}

/**
 * Renders one ability table for the monster statblock.
 */
export function renderAbilityTable(rows, abilityNames) {
  const body = rows
    .map((row) => `
      <tr>
        <td class="statblocks-ability-name">${escapeHtml(abilityNames[row.key])}</td>
        <td class="statblocks-ability-score">${escapeHtml(String(row.score))}</td>
        <td class="statblocks-ability-mod">${escapeHtml(row.modifier)}</td>
        <td class="statblocks-ability-save">${escapeHtml(row.save)}</td>
      </tr>
    `)
    .join("");

  return `<table class="statblocks-ability-table"><thead><tr><th></th><th></th><th>Mod</th><th>Save</th></tr></thead><tbody>${body}</tbody></table>`;
}

/**
 * Renders source metadata using either a page link or tokenized text.
 */
export function renderSource(source, sourcePage) {
  if (!source && !sourcePage) return "";
  return sourcePage
    ? renderSummaryRow("Source", renderInternalLink(sourcePage, source || sourcePage))
    : renderSummaryRow("Source", renderTokenizedText(source));
}

/**
 * Loads a page and either returns the whole block tree or a required named root subtree.
 *
 * Prerequisite: `configureRendererCore` must be called before this runs.
 */
export async function buildPageContext(pageName, options = {}) {
  const api = requireLogseqApi();
  const page = await api.Editor.getPage(pageName);
  if (!page) return null;

  const canonicalName = page.originalName || page.name || page.title || pageName;
  const pageBlocks = await api.Editor.getPageBlocksTree(canonicalName);
  const { rootAliases = [] } = options;

  if (!rootAliases.length) {
    const propertyMap = buildPropertyMap(page, pageBlocks);
    return { page, canonicalName, blocks: pageBlocks, propertyMap };
  }

  const rootBlock = findTopLevelBlock(pageBlocks, rootAliases);
  if (!rootBlock) {
    return {
      page,
      canonicalName,
      error: `Expected a top-level "${rootAliases[0]}" block on "${canonicalName}".`,
    };
  }

  const attributesBlock = findChildBlock(rootBlock, ["Attributes"]);
  if (!attributesBlock) {
    return {
      page,
      canonicalName,
      error: `Expected an "Attributes" block inside "${rootAliases[0]}" on "${canonicalName}".`,
    };
  }

  const scopedBlocks = getBlockChildren(rootBlock).filter((child) => child !== attributesBlock);
  const propertyMap = buildPropertyMapFromBlocks(getBlockChildren(attributesBlock));
  return {
    page,
    canonicalName,
    blocks: scopedBlocks,
    propertyMap,
    rootBlock,
    attributesBlock,
  };
}

/**
 * Concatenates a primary value with extra display fragments.
 */
export function buildSpellValue(value, extras = []) {
  return [value, ...extras.filter(Boolean)].filter(Boolean).join(" ");
}

/**
 * Formats spell duration with concentration when needed.
 */
export function buildSpellDuration(duration, concentration) {
  if (!duration) return concentration ? "Concentration" : "";
  if (!concentration) return duration;
  if (/concentration/i.test(duration)) return duration;
  return `Concentration, ${duration}`;
}

/**
 * Formats spell range and area into a single compact field.
 */
export function buildRangeArea(range, area) {
  if (range && area) return `${range} (${area})`;
  return range || area || "";
}

/**
 * Renders a field block for spell, weapon, and character metadata grids.
 */
export function renderFieldBlock(classPrefix, field) {
  if (!field.value) return "";
  return `<div class="${classPrefix}-field"><div class="${classPrefix}-field-label">${escapeHtml(field.label)}</div><div class="${classPrefix}-field-value">${renderTokenizedText(field.value)}</div></div>`;
}

/**
 * Inserts a starter template under the current block using the required root structure.
 *
 * Prerequisite: `configureRendererCore` must be called before this runs.
 */
export async function insertStarterTemplate({ rootHeading, starterBlocks, sections, macro }) {
  const api = requireLogseqApi();
  const currentBlock = await api.Editor.getCurrentBlock();
  if (!currentBlock?.uuid) return;

  const rootBlock = await api.Editor.insertBlock(currentBlock.uuid, rootHeading, { sibling: true });
  const attributesBlock = await api.Editor.insertBlock(rootBlock.uuid, "Attributes", { sibling: false });

  let attributeAnchor = null;
  for (const line of starterBlocks) {
    if (!attributeAnchor) {
      const inserted = await api.Editor.insertBlock(attributesBlock.uuid, line, { sibling: false });
      attributeAnchor = inserted.uuid;
    } else {
      const inserted = await api.Editor.insertBlock(attributeAnchor, line, { sibling: true });
      attributeAnchor = inserted.uuid;
    }
  }

  let rootAnchor = attributesBlock.uuid;
  for (const section of sections) {
    const headingBlock = await api.Editor.insertBlock(rootAnchor, section.heading, { sibling: true });
    rootAnchor = headingBlock.uuid;
    await api.Editor.insertBlock(headingBlock.uuid, section.example, { sibling: false });
  }

  await api.Editor.insertBlock(rootBlock.uuid, macro, { sibling: true });
}

/**
 * Inserts a renderer macro below the current block.
 *
 * Prerequisite: `configureRendererCore` must be called before this runs.
 */
export async function insertRendererMacro(macro) {
  const api = requireLogseqApi();
  const currentBlock = await api.Editor.getCurrentBlock();
  if (!currentBlock?.uuid) return;
  await api.Editor.insertBlock(currentBlock.uuid, macro, { sibling: true });
}

/**
 * Resolves a renderer request from macro arguments.
 */
export function getRendererRequest(argumentsList, renderers) {
  const macroName = String(argumentsList?.[0] || "").replace(/^:/, "").trim().toLowerCase();
  const renderer = renderers.find((candidate) => candidate.macroNames.includes(macroName));
  if (!renderer) return null;
  return { renderer, target: (argumentsList || []).slice(1).join(",").trim() };
}

/**
 * Handles a slotted Logseq macro render using the registered renderer modules.
 *
 * Prerequisite: `configureRendererCore` must be called before this runs.
 */
export async function renderMacroEvent(event, renderers) {
  const api = requireLogseqApi();
  const request = getRendererRequest(event?.payload?.arguments || [], renderers);
  if (!request) return;

  const currentPage = await api.Editor.getCurrentPage();
  const currentPageName = currentPage?.originalName || currentPage?.name || currentPage?.title || "";
  const pageName = request.target || currentPageName;
  const model = pageName ? await request.renderer.buildModel(pageName) : { error: "Statblocks could not determine which page to render." };
  const template = request.renderer.render(model);

  api.provideUI({ key: `statblocks-${event.slot}`, slot: event.slot, reset: true, template });
}
