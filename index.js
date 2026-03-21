
const logseqApi = window.logseq || window.parent?.logseq;
const CREATURE_MACRO_NAMES = new Set(["statblock", "statblocks"]);
const SPELL_MACRO_NAMES = new Set(["spellblock", "spellblocks"]);
const WEAPON_MACRO_NAMES = new Set(["weaponblock", "weaponblocks"]);
const LEFT_COLUMN_SECTIONS = new Set(["traits"]);
const RIGHT_COLUMN_SECTION_ORDER = [
  "actions",
  "spells",
  "bonusActions",
  "reactions",
  "legendaryActions",
  "mythicActions",
  "lairActions"
];
const CREATURE_SECTION_DEFINITIONS = [
  { key: "traits", title: "Traits", aliases: ["traits", "special traits", "abilities"], propertyAliases: ["traits"] },
  { key: "spells", title: "Spells", aliases: ["spells", "spellcasting"], propertyAliases: ["spells", "spellcasting"] },
  { key: "actions", title: "Actions", aliases: ["actions"], propertyAliases: ["actions"] },
  { key: "bonusActions", title: "Bonus Actions", aliases: ["bonus actions", "bonus-actions", "bonus_actions"], propertyAliases: ["bonus actions", "bonus-actions", "bonus_actions"] },
  { key: "reactions", title: "Reactions", aliases: ["reactions"], propertyAliases: ["reactions"] },
  { key: "legendaryActions", title: "Legendary Actions", aliases: ["legendary actions", "legendary-actions", "legendary_actions"], propertyAliases: ["legendary actions", "legendary-actions", "legendary_actions"], noteAliases: ["legendary description", "legendary-description", "legendary_description"] },
  { key: "mythicActions", title: "Mythic Actions", aliases: ["mythic actions", "mythic-actions", "mythic_actions"], propertyAliases: ["mythic actions", "mythic-actions", "mythic_actions"], noteAliases: ["mythic description", "mythic-description", "mythic_description"] },
  { key: "lairActions", title: "Lair Actions", aliases: ["lair actions", "lair-actions", "lair_actions"], propertyAliases: ["lair actions", "lair-actions", "lair_actions"], noteAliases: ["lair description", "lair-description", "lair_description"] }
];
const SPELL_SECTION_DEFINITIONS = [
  { key: "description", title: "Description", aliases: ["description"], propertyAliases: ["description", "desc"] },
  { key: "atHigherLevels", title: "At Higher Levels", aliases: ["at higher levels", "higher levels", "at-higher-levels", "higher-levels"], propertyAliases: ["at higher levels", "higher levels", "at-higher-levels", "higher-levels"] },
  { key: "classes", title: "Classes", aliases: ["classes"], propertyAliases: ["classes"] },
  { key: "notes", title: "Notes", aliases: ["notes"], propertyAliases: ["notes"] }
];
const WEAPON_SECTION_DEFINITIONS = [
  { key: "description", title: "Description", aliases: ["description"], propertyAliases: ["description", "desc"] },
  { key: "notes", title: "Notes", aliases: ["notes"], propertyAliases: ["notes"] }
];
const DETAIL_ROWS = [
  { label: "Resistances", aliases: ["resistances", "damage resistances", "damage-resistances", "damage_resistances"] },
  { label: "Immunities", aliases: ["immunities", "damage immunities", "damage-immunities", "damage_immunities"] },
  { label: "Vulnerabilities", aliases: ["vulnerabilities", "damage vulnerabilities", "damage-vulnerabilities", "damage_vulnerabilities"] },
  { label: "Condition Immunities", aliases: ["condition immunities", "condition-immunities", "condition_immunities"] },
  { label: "Skills", aliases: ["skills"] },
  { label: "Senses", aliases: ["senses"] },
  { label: "Languages", aliases: ["languages"] },
  { label: "Challenge", aliases: ["challenge", "cr"] }
];
const ABILITY_NAMES = { str: "STR", dex: "DEX", con: "CON", int: "INT", wis: "WIS", cha: "CHA" };
const ABILITY_TABLE_GROUPS = [["str", "dex", "con"], ["int", "wis", "cha"]];
const STYLES_SLOT_HELPERS = [
  ".lsp-hook-ui-slot .statblocks-slot { width: 100%; }",
  ".block-content-inner .statblocks-slot { width: 100%; }"
].join("\n");

let pageIndexPromise = null;
function normalizeKey(value) {
  return String(value || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "");
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, "&#96;");
}

function textFromValue(value) {
  if (value == null) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(textFromValue).filter(Boolean).join(", ");
  if (typeof value === "object") {
    if (typeof value.name === "string") return value.name;
    if (typeof value.title === "string") return value.title;
    if (value.value != null) return textFromValue(value.value);
    return Object.values(value).map(textFromValue).filter(Boolean).join(", ");
  }
  return String(value).trim();
}

function getBlockText(block) {
  return String(block?.content || block?.title || "").trim();
}

function getBlockChildren(block) {
  if (!Array.isArray(block?.children)) return [];
  return block.children.filter((child) => child && typeof child === "object" && !Array.isArray(child));
}

function walkBlocks(blocks, visitor) {
  for (const block of blocks || []) {
    if (!block || typeof block !== "object" || Array.isArray(block)) continue;
    visitor(block);
    walkBlocks(getBlockChildren(block), visitor);
  }
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function splitNameAndBody(text) {
  const trimmed = String(text || "").trim();
  const match = trimmed.match(/^(.+?)(?:\.\s+|:\s+)(.+)$/s);
  if (!match) return { name: "", body: trimmed };
  return { name: match[1].trim(), body: match[2].trim() };
}

function parseNumericModifier(text) {
  const match = String(text || "").match(/[+-]?\d+/);
  return match ? Number(match[0]) : 0;
}

function formatModifier(value) {
  const number = Number(value);
  const safeNumber = Number.isNaN(number) ? 0 : number;
  return safeNumber >= 0 ? `+${safeNumber}` : `${safeNumber}`;
}

function getAbilityModifier(scoreText) {
  const score = parseNumericModifier(scoreText);
  return Math.floor((score - 10) / 2);
}

function truncateText(value, maxLength = 180) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, Math.max(0, maxLength - 1)).trim()}...`;
}

function buildPropertyMap(page, blocks) {
  const map = new Map();
  const propertySources = [page?.properties, page?.propertiesTextValues, page?.["properties-text-values"]];

  for (const source of propertySources) {
    for (const [key, value] of Object.entries(source || {})) {
      const normalized = normalizeKey(key);
      if (!normalized) continue;
      const textValue = textFromValue(value);
      if (!textValue) continue;
      map.set(normalized, textValue);
    }
  }

  walkBlocks(blocks, (block) => {
    const text = getBlockText(block);
    const match = text.match(/^([^:\n]+?)::\s*(.+)$/);
    if (!match) return;
    const normalized = normalizeKey(match[1]);
    if (!normalized || map.has(normalized)) return;
    map.set(normalized, match[2].trim());
  });

  return map;
}

function getProperty(propertyMap, aliases) {
  for (const alias of aliases) {
    const value = propertyMap.get(normalizeKey(alias));
    if (value) return value;
  }
  return "";
}

function parseSaveMap(text) {
  const source = String(text || "");
  const map = new Map();
  const patterns = [
    { key: "str", pattern: /(?:^|,|;)\s*(?:str|strength)\s*([+-]\d+)/gi },
    { key: "dex", pattern: /(?:^|,|;)\s*(?:dex|dexterity)\s*([+-]\d+)/gi },
    { key: "con", pattern: /(?:^|,|;)\s*(?:con|constitution)\s*([+-]\d+)/gi },
    { key: "int", pattern: /(?:^|,|;)\s*(?:int|intelligence)\s*([+-]\d+)/gi },
    { key: "wis", pattern: /(?:^|,|;)\s*(?:wis|wisdom)\s*([+-]\d+)/gi },
    { key: "cha", pattern: /(?:^|,|;)\s*(?:cha|charisma)\s*([+-]\d+)/gi }
  ];

  for (const item of patterns) {
    const match = item.pattern.exec(source);
    if (match) {
      map.set(item.key, parseNumericModifier(match[1]));
      item.pattern.lastIndex = 0;
    }
  }

  return map;
}

function findSectionDefinition(text, definitions) {
  const trimmed = String(text || "").trim();
  for (const definition of definitions) {
    for (const alias of definition.aliases) {
      const matcher = new RegExp(`^${escapeRegex(alias)}(?:\\s*[:.-]\\s*(.*))?$`, "i");
      const match = trimmed.match(matcher);
      if (match) return { definition, note: match[1] ? match[1].trim() : "" };
    }
  }
  return null;
}

function parsePropertyEntries(value) {
  return String(value || "")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => ({ text: line, children: [] }));
}

function collectSections(blocks, propertyMap, definitions) {
  const sections = new Map();

  walkBlocks(blocks, (block) => {
    const info = findSectionDefinition(getBlockText(block), definitions);
    if (!info || sections.has(info.definition.key)) return;
    sections.set(info.definition.key, {
      key: info.definition.key,
      title: info.definition.title,
      note: info.note,
      entries: getBlockChildren(block).map((child) => ({ text: getBlockText(child), children: getBlockChildren(child) }))
    });
  });

  for (const definition of definitions) {
    if (!sections.has(definition.key)) {
      const propertyValue = getProperty(propertyMap, definition.propertyAliases || []);
      if (propertyValue) {
        sections.set(definition.key, {
          key: definition.key,
          title: definition.title,
          note: definition.noteAliases ? getProperty(propertyMap, definition.noteAliases) : "",
          entries: parsePropertyEntries(propertyValue)
        });
      }
    } else if (definition.noteAliases) {
      const current = sections.get(definition.key);
      if (!current.note) current.note = getProperty(propertyMap, definition.noteAliases);
    }
  }

  return sections;
}

function extractAliasesFromPage(page) {
  const aliases = [];
  const propertySources = [page?.properties, page?.propertiesTextValues, page?.["properties-text-values"]];
  const addAliases = (value) => {
    const text = textFromValue(value);
    if (!text) return;
    for (const alias of text.split(/,\s*/)) {
      if (alias.trim()) aliases.push(alias.trim());
    }
  };

  for (const source of propertySources) {
    if (!source) continue;
    addAliases(source.alias);
    addAliases(source.aliases);
  }

  return aliases;
}

async function buildPageIndex(force = false) {
  if (pageIndexPromise && !force) return pageIndexPromise;
  pageIndexPromise = (async () => {
    const index = new Map();
    const pages = await logseqApi.Editor.getAllPages();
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

async function resolvePageReference(reference) {
  const clean = String(reference || "").trim();
  if (!clean) return "";
  const normalized = normalizeKey(clean);
  if (!normalized) return "";

  const directPage = await logseqApi.Editor.getPage(clean);
  const directCanonical = directPage?.originalName || directPage?.name || directPage?.title || "";
  if (directCanonical) {
    if (pageIndexPromise) (await pageIndexPromise).set(normalized, directCanonical);
    return directCanonical;
  }

  const index = await buildPageIndex();
  return index.get(normalized) || "";
}

function renderInternalLink(pageName, label, options = {}) {
  const { className = "" } = options;
  const classes = ["statblocks-link", className].filter(Boolean).join(" ");
  return `<button type="button" class="${classes}" data-page="${escapeAttr(pageName)}" data-on-click="openPage">${escapeHtml(label)}</button>`;
}

function renderExternalLink(href, label) {
  return `<a class="statblocks-external-link" href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
}

function extractImageSource(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  const markdownMatch = text.match(/^!\[[^\]]*\]\(([^)]+)\)$/);
  return markdownMatch ? markdownMatch[1].trim() : text;
}

function renderTokenizedText(text, options = {}) {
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

async function renderSpellReferenceList(text, options = {}) {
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

function renderNestedList(children, options = {}) {
  const items = [];
  for (const child of children || []) {
    const text = getBlockText(child);
    if (!text) continue;
    items.push(`<li>${renderTokenizedText(text, options)}${renderNestedList(getBlockChildren(child), options)}</li>`);
  }
  return items.length ? `<ul class="statblocks-nested-list">${items.join("")}</ul>` : "";
}
async function enrichCreatureEntries(entries, mode = "trait") {
  const output = [];
  for (const entry of entries || []) {
    const text = String(entry?.text || "").trim();
    if (!text && !(entry?.children || []).length) continue;

    if (mode === "text") {
      output.push({ name: "", linkedNamePage: "", bodyHtml: renderTokenizedText(text), nestedHtml: renderNestedList(entry.children) });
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
      nestedHtml: renderNestedList(entry.children)
    });
  }
  return output;
}

async function enrichSpellEntries(entries) {
  const output = [];
  for (const entry of entries || []) {
    const text = String(entry?.text || "").trim();
    if (!text && !(entry?.children || []).length) continue;
    output.push({ bodyHtml: renderTokenizedText(text), nestedHtml: renderNestedList(entry.children) });
  }
  return output;
}

function renderCreatureSection(section, entries) {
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

function renderSpellSection(section, entries, options = {}) {
  const { hideTitle = false } = options;
  if (!entries.length && !section?.note) return "";
  const note = section?.note ? `<div class="spellblocks-section-note">${renderTokenizedText(section.note)}</div>` : "";
  const title = hideTitle ? "" : `<div class="spellblocks-section-title">${escapeHtml(section.title)}</div>`;
  const body = entries.map((entry) => `<div class="spellblocks-entry">${entry.bodyHtml}${entry.nestedHtml}</div>`).join("");
  return `<section class="spellblocks-section">${title}${note}${body}</section>`;
}

function renderWeaponSection(section, entries, options = {}) {
  const { hideTitle = false } = options;
  if (!entries.length && !section?.note) return "";
  const note = section?.note ? `<div class="weaponblocks-section-note">${renderTokenizedText(section.note)}</div>` : "";
  const title = hideTitle ? "" : `<div class="weaponblocks-section-title">${escapeHtml(section.title)}</div>`;
  const body = entries.map((entry) => `<div class="weaponblocks-entry">${entry.bodyHtml}${entry.nestedHtml}</div>`).join("");
  return `<section class="weaponblocks-section">${title}${note}${body}</section>`;
}

function renderSummaryRow(label, valueHtml) {
  if (!valueHtml) return "";
  return `<div class="statblocks-summary-row"><span class="statblocks-label">${escapeHtml(label)}</span> ${valueHtml}</div>`;
}

function renderAbilityTable(rows) {
  const body = rows.map((row) => `
      <tr>
        <td class="statblocks-ability-name">${escapeHtml(ABILITY_NAMES[row.key])}</td>
        <td class="statblocks-ability-score">${escapeHtml(String(row.score))}</td>
        <td class="statblocks-ability-mod">${escapeHtml(formatModifier(row.modifier))}</td>
        <td class="statblocks-ability-save">${escapeHtml(formatModifier(row.save))}</td>
      </tr>
    `).join("");
  return `<table class="statblocks-ability-table"><thead><tr><th></th><th></th><th>Mod</th><th>Save</th></tr></thead><tbody>${body}</tbody></table>`;
}

function renderSource(source, sourcePage) {
  if (!source && !sourcePage) return "";
  return sourcePage
    ? renderSummaryRow("Source", renderInternalLink(sourcePage, source || sourcePage))
    : renderSummaryRow("Source", renderTokenizedText(source));
}

async function buildPageContext(pageName) {
  const page = await logseqApi.Editor.getPage(pageName);
  if (!page) return null;
  const canonicalName = page.originalName || page.name || page.title || pageName;
  const blocks = await logseqApi.Editor.getPageBlocksTree(canonicalName);
  const propertyMap = buildPropertyMap(page, blocks);
  return { page, canonicalName, blocks, propertyMap };
}

async function buildStatblockModel(pageName) {
  const context = await buildPageContext(pageName);
  if (!context) return { error: `No page named \"${pageName}\" was found.` };

  const { canonicalName, blocks, propertyMap } = context;
  const savesMap = parseSaveMap(getProperty(propertyMap, ["saves", "saving throws", "saving-throws"]));
  const sections = collectSections(blocks, propertyMap, CREATURE_SECTION_DEFINITIONS);
  const name = getProperty(propertyMap, ["statblock name", "statblock-name", "statblock_name"]) || canonicalName;
  const size = getProperty(propertyMap, ["size"]);
  const type = getProperty(propertyMap, ["type"]);
  const alignment = getProperty(propertyMap, ["alignment"]);

  const abilities = Object.keys(ABILITY_NAMES).map((key) => {
    const raw = getProperty(propertyMap, [key, ABILITY_NAMES[key]]);
    const score = parseNumericModifier(raw);
    const modifier = getAbilityModifier(raw);
    return { key, score, modifier, save: savesMap.has(key) ? savesMap.get(key) : modifier };
  });

  const groupedAbilityTables = ABILITY_TABLE_GROUPS.map((group) => renderAbilityTable(group.map((key) => abilities.find((ability) => ability.key === key)))).join("");
  const detailsHtml = DETAIL_ROWS.map((detail) => renderSummaryRow(detail.label, renderTokenizedText(getProperty(propertyMap, detail.aliases)))).join("");
  const initiative = getProperty(propertyMap, ["initiative"]);
  const armorClass = getProperty(propertyMap, ["ac", "armor class", "armor-class"]);
  const hitPoints = getProperty(propertyMap, ["hp", "hit points", "hit-points"]);
  const speed = getProperty(propertyMap, ["speed"]);
  const source = getProperty(propertyMap, ["source"]);
  const sourcePage = getProperty(propertyMap, ["source page", "source-page", "source_page"]);

  const renderedSections = new Map();
  for (const definition of CREATURE_SECTION_DEFINITIONS) {
    const section = sections.get(definition.key);
    if (!section) continue;
    const mode = definition.key === "spells" ? "spelllist" : "trait";
    const entries = await enrichCreatureEntries(section.entries, mode);
    const html = renderCreatureSection(section, entries);
    if (html.trim()) renderedSections.set(definition.key, html);
  }

  const leftSections = CREATURE_SECTION_DEFINITIONS
    .filter((definition) => LEFT_COLUMN_SECTIONS.has(definition.key))
    .map((definition) => renderedSections.get(definition.key) || "")
    .filter(Boolean);

  const rightSections = RIGHT_COLUMN_SECTION_ORDER.map((key) => renderedSections.get(key) || "").filter(Boolean);

  return {
    type: "creature",
    canonicalName,
    name,
    meta: [size, type, alignment].filter(Boolean).join(", "),
    armorClass,
    initiative,
    hitPoints,
    speed,
    detailsHtml,
    groupedAbilityTables,
    leftSectionsHtml: leftSections.join(""),
    rightSectionsHtml: rightSections.join(""),
    sourceHtml: renderSource(source, sourcePage)
  };
}

function buildSpellValue(value, extras = []) {
  return [value, ...extras.filter(Boolean)].filter(Boolean).join(" ");
}

function buildSpellDuration(duration, concentration) {
  if (!duration) return concentration ? "Concentration" : "";
  if (!concentration) return duration;
  if (/concentration/i.test(duration)) return duration;
  return `Concentration, ${duration}`;
}

function buildRangeArea(range, area) {
  if (range && area) return `${range} (${area})`;
  return range || area || "";
}

function buildSpellFields(propertyMap) {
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

  return [
    { label: "Level", value: buildSpellValue(level, ritual ? [`(${ritual})`] : []) },
    { label: "Casting Time", value: castingTime },
    { label: "Range/Area", value: buildRangeArea(range, area) },
    { label: "Components", value: components },
    { label: "Duration", value: buildSpellDuration(duration, concentration) },
    { label: "School", value: school },
    { label: "Attack/Save", value: attackSave },
    { label: "Damage/Effect", value: damage }
  ];
}

function buildWeaponFields(propertyMap) {
  const weaponType = getProperty(propertyMap, ["weapon-type", "weapon type", "type"]);
  const attributes = getProperty(propertyMap, ["attributes", "attribute"]);
  const damage = getProperty(propertyMap, ["damage", "dice-damage", "dice damage", "weapon damage", "weapon-damage"]);
  const damageType = getProperty(propertyMap, ["damage-type", "damage type"]);
  const properties = getProperty(propertyMap, ["properties"]);
  const magicalEffects = getProperty(propertyMap, ["magical-effects", "magical effects", "effects", "special effects", "special-effects"]);
  const charges = getProperty(propertyMap, ["charges"]);
  const recharge = getProperty(propertyMap, ["recharge", "recovery"]);

  return [
    { label: "Weapon Type", value: weaponType },
    { label: "Attributes", value: attributes },
    { label: "Damage", value: buildSpellValue(damage, damageType ? [damageType] : []) },
    { label: "Properties", value: properties },
    { label: "Magical Effects", value: magicalEffects },
    { label: "Charges", value: charges },
    { label: "Recharge", value: recharge }
  ];
}

async function buildSpellModel(pageName) {
  const context = await buildPageContext(pageName);
  if (!context) return { error: `No page named \"${pageName}\" was found.` };

  const { canonicalName, blocks, propertyMap } = context;
  const name = getProperty(propertyMap, ["spell-name", "spell name"]) || canonicalName;
  const source = getProperty(propertyMap, ["source"]);
  const sourcePage = getProperty(propertyMap, ["source page", "source-page", "source_page"]);
  const fields = buildSpellFields(propertyMap);
  const sections = collectSections(blocks, propertyMap, SPELL_SECTION_DEFINITIONS);

  const descriptionEntries = await enrichSpellEntries(sections.get("description")?.entries || []);
  const descriptionHtml = renderSpellSection({ title: "Description", note: sections.get("description")?.note || "" }, descriptionEntries, { hideTitle: true });

  const secondarySections = [];
  for (const definition of SPELL_SECTION_DEFINITIONS.filter((item) => item.key !== "description")) {
    const section = sections.get(definition.key);
    if (!section) continue;
    const entries = await enrichSpellEntries(section.entries);
    const html = renderSpellSection(section, entries);
    if (html.trim()) secondarySections.push(html);
  }

  return {
    type: "spell",
    canonicalName,
    name,
    fields,
    descriptionHtml,
    secondarySectionsHtml: secondarySections.join(""),
    sourceHtml: renderSource(source, sourcePage)
  };
}

function renderSpellField(field) {
  if (!field.value) return "";
  return `<div class="spellblocks-field"><div class="spellblocks-field-label">${escapeHtml(field.label)}</div><div class="spellblocks-field-value">${renderTokenizedText(field.value)}</div></div>`;
}

async function buildWeaponModel(pageName) {
  const context = await buildPageContext(pageName);
  if (!context) return { error: `No page named "${pageName}" was found.` };

  const { canonicalName, blocks, propertyMap } = context;
  const name = getProperty(propertyMap, ["weapon-name", "weapon name", "item-name", "item name"]) || canonicalName;
  const imageSrc = extractImageSource(getProperty(propertyMap, ["image", "image-url", "image url", "art", "artwork"]));
  const source = getProperty(propertyMap, ["source"]);
  const sourcePage = getProperty(propertyMap, ["source page", "source-page", "source_page"]);
  const fields = buildWeaponFields(propertyMap);
  const sections = collectSections(blocks, propertyMap, WEAPON_SECTION_DEFINITIONS);

  const descriptionEntries = await enrichSpellEntries(sections.get("description")?.entries || []);
  const descriptionHtml = renderWeaponSection({ title: "Description", note: sections.get("description")?.note || "" }, descriptionEntries, { hideTitle: true });

  const secondarySections = [];
  for (const definition of WEAPON_SECTION_DEFINITIONS.filter((item) => item.key !== "description")) {
    const section = sections.get(definition.key);
    if (!section) continue;
    const entries = await enrichSpellEntries(section.entries);
    const html = renderWeaponSection(section, entries);
    if (html.trim()) secondarySections.push(html);
  }

  return {
    type: "weapon",
    canonicalName,
    name,
    imageSrc,
    fields,
    descriptionHtml,
    secondarySectionsHtml: secondarySections.join(""),
    sourceHtml: renderSource(source, sourcePage)
  };
}

function renderWeaponField(field) {
  if (!field.value) return "";
  return `<div class="weaponblocks-field"><div class="weaponblocks-field-label">${escapeHtml(field.label)}</div><div class="weaponblocks-field-value">${renderTokenizedText(field.value)}</div></div>`;
}

function renderStatblock(model) {
  if (model.error) return `<div class="statblocks-slot"><div class="statblocks-error">${escapeHtml(model.error)}</div></div>`;

  return `<div class="statblocks-slot"><article class="statblocks-card"><div class="statblocks-inner"><header class="statblocks-header"><button type="button" class="statblocks-title-link" data-page="${escapeAttr(model.canonicalName)}" data-on-click="openPage">${escapeHtml(model.name)}</button>${model.meta ? `<div class="statblocks-meta">${escapeHtml(model.meta)}</div>` : ""}</header><div class="statblocks-rule"></div><div class="statblocks-body"><div class="statblocks-column statblocks-left">${renderSummaryRow("AC", renderTokenizedText(model.armorClass))}${renderSummaryRow("Initiative", renderTokenizedText(model.initiative))}${renderSummaryRow("HP", renderTokenizedText(model.hitPoints))}${renderSummaryRow("Speed", renderTokenizedText(model.speed))}<div class="statblocks-abilities">${model.groupedAbilityTables}</div>${model.detailsHtml}${model.leftSectionsHtml}${model.sourceHtml}</div><div class="statblocks-column statblocks-right">${model.rightSectionsHtml}</div></div></div></article></div>`;
}

function renderSpellCard(model) {
  if (model.error) return `<div class="statblocks-slot"><div class="statblocks-error">${escapeHtml(model.error)}</div></div>`;
  const fieldsHtml = model.fields.map(renderSpellField).filter(Boolean).join("");
  return `<div class="statblocks-slot spellblocks-slot"><article class="statblocks-card spellblocks-card"><div class="statblocks-inner spellblocks-inner"><header class="spellblocks-header"><button type="button" class="spellblocks-title" data-page="${escapeAttr(model.canonicalName)}" data-on-click="openPage">${escapeHtml(model.name)}</button></header><div class="spellblocks-rule"></div><section class="spellblocks-grid">${fieldsHtml}</section>${model.descriptionHtml}${model.secondarySectionsHtml}${model.sourceHtml ? `<div class="spellblocks-source">${model.sourceHtml}</div>` : ""}</div></article></div>`;
}

function renderWeaponCard(model) {
  if (model.error) return `<div class="statblocks-slot"><div class="statblocks-error">${escapeHtml(model.error)}</div></div>`;
  const fieldsHtml = model.fields.map(renderWeaponField).filter(Boolean).join("");
  const imageHtml = model.imageSrc ? `<figure class="weaponblocks-media"><img class="weaponblocks-image" src="${escapeAttr(model.imageSrc)}" alt="${escapeAttr(model.name)}"></figure>` : "";
  return `<div class="statblocks-slot weaponblocks-slot"><article class="statblocks-card weaponblocks-card"><div class="statblocks-inner weaponblocks-inner"><header class="weaponblocks-header"><button type="button" class="weaponblocks-title" data-page="${escapeAttr(model.canonicalName)}" data-on-click="openPage">${escapeHtml(model.name)}</button></header>${imageHtml}<div class="weaponblocks-rule"></div><section class="weaponblocks-grid">${fieldsHtml}</section>${model.descriptionHtml}${model.secondarySectionsHtml}${model.sourceHtml ? `<div class="weaponblocks-source">${model.sourceHtml}</div>` : ""}</div></article></div>`;
}
function getRendererRequest(argumentsList) {
  const macroName = String(argumentsList?.[0] || "").replace(/^:/, "").trim().toLowerCase();
  if (CREATURE_MACRO_NAMES.has(macroName)) return { type: "creature", target: (argumentsList || []).slice(1).join(",").trim() };
  if (SPELL_MACRO_NAMES.has(macroName)) return { type: "spell", target: (argumentsList || []).slice(1).join(",").trim() };
  if (WEAPON_MACRO_NAMES.has(macroName)) return { type: "weapon", target: (argumentsList || []).slice(1).join(",").trim() };
  return null;
}

async function renderMacro(event) {
  const request = getRendererRequest(event?.payload?.arguments || []);
  if (!request) return;

  const currentPage = await logseqApi.Editor.getCurrentPage();
  const currentPageName = currentPage?.originalName || currentPage?.name || currentPage?.title || "";
  const pageName = request.target || currentPageName;
  const model = pageName
    ? await (request.type === "spell"
      ? buildSpellModel(pageName)
      : request.type === "weapon"
        ? buildWeaponModel(pageName)
        : buildStatblockModel(pageName))
    : { error: "Statblocks could not determine which page to render." };
  const template = request.type === "spell" ? renderSpellCard(model) : request.type === "weapon" ? renderWeaponCard(model) : renderStatblock(model);

  logseqApi.provideUI({ key: `statblocks-${event.slot}`, slot: event.slot, reset: true, template });
}

async function insertCreatureStarterBlocks() {
  const currentBlock = await logseqApi.Editor.getCurrentBlock();
  if (!currentBlock?.uuid) return;

  const starterBlocks = [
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
    "source:: [[Monster Manual]]"
  ];

  let anchor = currentBlock.uuid;
  for (const line of starterBlocks) {
    const inserted = await logseqApi.Editor.insertBlock(anchor, line, { sibling: true });
    anchor = inserted.uuid;
  }

  const sections = [
    { heading: "Traits", example: "Amphibious. The creature can breathe air and water." },
    { heading: "Spells", example: "At will: [[Light]], [[Mage Hand]]" },
    { heading: "Actions", example: "Bite. Melee Attack Roll: +5, reach 5 ft. Hit: 8 (1d10 + 3) piercing damage." },
    { heading: "Reactions", example: "Parry. The creature adds 2 to its AC against one melee attack that would hit it." },
    { heading: "Legendary Actions", example: "Attack. The creature makes one [[Bite]] attack." }
  ];

  for (const section of sections) {
    const headingBlock = await logseqApi.Editor.insertBlock(anchor, section.heading, { sibling: true });
    anchor = headingBlock.uuid;
    await logseqApi.Editor.insertBlock(headingBlock.uuid, section.example, { sibling: false });
  }

  await logseqApi.Editor.insertBlock(anchor, "{{renderer :statblocks}}", { sibling: true });
}
function insertSpellStarterBlocks() {
  return (async () => {
    const currentBlock = await logseqApi.Editor.getCurrentBlock();
    if (!currentBlock?.uuid) return;

    const starterBlocks = [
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
      "classes:: [[Sorcerer]], [[Wizard]]",
      "source:: [[Player's Handbook]]"
    ];

    let anchor = currentBlock.uuid;
    for (const line of starterBlocks) {
      const inserted = await logseqApi.Editor.insertBlock(anchor, line, { sibling: true });
      anchor = inserted.uuid;
    }

    const sections = [
      { heading: "Description", example: "A bright streak flashes from your pointing finger to a point you choose within range and blossoms with a low roar into an explosion of flame." },
      { heading: "At Higher Levels", example: "When you cast this spell using a spell slot of 4th level or higher, the damage increases by 1d6 for each slot level above 3rd." },
      { heading: "Classes", example: "[[Sorcerer]], [[Wizard]]" },
      { heading: "Notes", example: "Open flames can ignite unattended flammable objects in the area." }
    ];

    for (const section of sections) {
      const headingBlock = await logseqApi.Editor.insertBlock(anchor, section.heading, { sibling: true });
      anchor = headingBlock.uuid;
      await logseqApi.Editor.insertBlock(headingBlock.uuid, section.example, { sibling: false });
    }

    await logseqApi.Editor.insertBlock(anchor, "{{renderer :spellblocks}}", { sibling: true });
  })();
}

function insertWeaponStarterBlocks() {
  return (async () => {
    const currentBlock = await logseqApi.Editor.getCurrentBlock();
    if (!currentBlock?.uuid) return;

    const starterBlocks = [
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
      "source:: [[Dungeon Master's Guide]]"
    ];

    let anchor = currentBlock.uuid;
    for (const line of starterBlocks) {
      const inserted = await logseqApi.Editor.insertBlock(anchor, line, { sibling: true });
      anchor = inserted.uuid;
    }

    const sections = [
      { heading: "Description", example: "A blackened steel sword etched with ember-red runes. The blade is warm to the touch even when sheathed." },
      { heading: "Notes", example: "The magical flare does not recharge until the weapon finishes a long rest with at least 1 charge remaining." }
    ];

    for (const section of sections) {
      const headingBlock = await logseqApi.Editor.insertBlock(anchor, section.heading, { sibling: true });
      anchor = headingBlock.uuid;
      await logseqApi.Editor.insertBlock(headingBlock.uuid, section.example, { sibling: false });
    }

    await logseqApi.Editor.insertBlock(anchor, "{{renderer :weaponblocks}}", { sibling: true });
  })();
}

async function insertRendererMacro(macro) {
  const currentBlock = await logseqApi.Editor.getCurrentBlock();
  if (!currentBlock?.uuid) return;
  await logseqApi.Editor.insertBlock(currentBlock.uuid, macro, { sibling: true });
}

async function loadStyles() {
  const response = await fetch("./styles.css");
  if (!response.ok) throw new Error(`Could not load styles.css (${response.status})`);
  const css = await response.text();
  logseqApi.provideStyle(`${STYLES_SLOT_HELPERS}\n${css}`);
}

function clearCaches() {
  pageIndexPromise = null;
}

function normalizePageNameInput(value) {
  return String(value || "").trim();
}

function registerCommands() {
  logseqApi.Editor.registerSlashCommand("Insert statblock renderer", () => insertRendererMacro("{{renderer :statblocks}}"));
  logseqApi.Editor.registerSlashCommand("Insert spellblock renderer", () => insertRendererMacro("{{renderer :spellblocks}}"));
  logseqApi.Editor.registerSlashCommand("Insert weaponblock renderer", () => insertRendererMacro("{{renderer :weaponblocks}}"));
  logseqApi.Editor.registerSlashCommand("Insert creature statblock starter", insertCreatureStarterBlocks);
  logseqApi.Editor.registerSlashCommand("Insert spellblock starter", insertSpellStarterBlocks);
  logseqApi.Editor.registerSlashCommand("Insert weaponblock starter", insertWeaponStarterBlocks);

  logseqApi.App.registerCommandPalette(
    { key: "statblocks-insert-renderer", label: "Statblocks: Insert creature renderer macro" },
    () => insertRendererMacro("{{renderer :statblocks}}")
  );
  logseqApi.App.registerCommandPalette(
    { key: "statblocks-insert-spell-renderer", label: "Statblocks: Insert spell renderer macro" },
    () => insertRendererMacro("{{renderer :spellblocks}}")
  );
  logseqApi.App.registerCommandPalette(
    { key: "statblocks-insert-weapon-renderer", label: "Statblocks: Insert weapon renderer macro" },
    () => insertRendererMacro("{{renderer :weaponblocks}}")
  );
  logseqApi.App.registerCommandPalette(
    { key: "statblocks-insert-creature-starter", label: "Statblocks: Insert creature starter blocks" },
    insertCreatureStarterBlocks
  );
  logseqApi.App.registerCommandPalette(
    { key: "statblocks-insert-spell-starter", label: "Statblocks: Insert spell starter blocks" },
    insertSpellStarterBlocks
  );
  logseqApi.App.registerCommandPalette(
    { key: "statblocks-insert-weapon-starter", label: "Statblocks: Insert weapon starter blocks" },
    insertWeaponStarterBlocks
  );
}

async function main() {
  await loadStyles();

  logseqApi.provideModel({
    async openPage(event) {
      const dataset = event?.dataset || event?.target?.dataset || event?.currentTarget?.dataset || {};
      const pageName = normalizePageNameInput(dataset.page || event?.page || event?.name);
      if (!pageName) return;
      await logseqApi.App.pushState("page", { name: pageName });
    }
  });

  logseqApi.App.onMacroRendererSlotted((event) => {
    renderMacro(event).catch((error) => console.error("[statblocks] render error", error));
  });

  registerCommands();

  if (logseqApi.DB?.onChanged) logseqApi.DB.onChanged(() => clearCaches());
  if (logseqApi.App?.onCurrentGraphChanged) logseqApi.App.onCurrentGraphChanged(() => clearCaches());

  console.log("[statblocks] loaded");
}

if (!logseqApi) {
  console.error("[statblocks] Logseq API not found.");
} else {
  logseqApi.ready(main).catch((error) => console.error("[statblocks] failed to load", error));
}

