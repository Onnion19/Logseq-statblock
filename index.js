const logseqApi = window.logseq || window.parent?.logseq;

const MACRO_NAMES = new Set(["statblock", "statblocks"]);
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
const SECTION_DEFINITIONS = [
  {
    key: "traits",
    title: "Traits",
    aliases: ["traits", "special traits", "abilities"],
    propertyAliases: ["traits"]
  },
  {
    key: "spells",
    title: "Spells",
    aliases: ["spells", "spellcasting"],
    propertyAliases: ["spells", "spellcasting"]
  },
  {
    key: "actions",
    title: "Actions",
    aliases: ["actions"],
    propertyAliases: ["actions"]
  },
  {
    key: "bonusActions",
    title: "Bonus Actions",
    aliases: ["bonus actions", "bonus-actions", "bonus_actions"],
    propertyAliases: ["bonus actions", "bonus-actions", "bonus_actions"]
  },
  {
    key: "reactions",
    title: "Reactions",
    aliases: ["reactions"],
    propertyAliases: ["reactions"]
  },
  {
    key: "legendaryActions",
    title: "Legendary Actions",
    aliases: ["legendary actions", "legendary-actions", "legendary_actions"],
    propertyAliases: ["legendary actions", "legendary-actions", "legendary_actions"],
    noteAliases: ["legendary description", "legendary-description", "legendary_description"]
  },
  {
    key: "mythicActions",
    title: "Mythic Actions",
    aliases: ["mythic actions", "mythic-actions", "mythic_actions"],
    propertyAliases: ["mythic actions", "mythic-actions", "mythic_actions"],
    noteAliases: ["mythic description", "mythic-description", "mythic_description"]
  },
  {
    key: "lairActions",
    title: "Lair Actions",
    aliases: ["lair actions", "lair-actions", "lair_actions"],
    propertyAliases: ["lair actions", "lair-actions", "lair_actions"],
    noteAliases: ["lair description", "lair-description", "lair_description"]
  }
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

const ABILITY_NAMES = {
  str: "STR",
  dex: "DEX",
  con: "CON",
  int: "INT",
  wis: "WIS",
  cha: "CHA"
};

const ABILITY_TABLE_GROUPS = [
  ["str", "dex", "con"],
  ["int", "wis", "cha"]
];

const STYLES_SLOT_HELPERS = [
  ".lsp-hook-ui-slot .statblocks-slot { width: 100%; }",
  ".block-content-inner .statblocks-slot { width: 100%; }"
].join("\n");

let pageIndexPromise = null;

function normalizeKey(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "");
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
  if (Array.isArray(value)) {
    return value.map(textFromValue).filter(Boolean).join(", ");
  }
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
  if (!match) {
    return { name: "", body: trimmed };
  }
  return {
    name: match[1].trim(),
    body: match[2].trim()
  };
}

function parseNumericModifier(text) {
  const match = String(text || "").match(/[+-]?\d+/);
  if (!match) return 0;
  return Number(match[0]);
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

function buildPropertyMap(page, blocks) {
  const map = new Map();

  const propertySources = [
    page?.properties,
    page?.propertiesTextValues,
    page?.["properties-text-values"]
  ];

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

function findSectionDefinition(text) {
  const trimmed = String(text || "").trim();
  for (const definition of SECTION_DEFINITIONS) {
    for (const alias of definition.aliases) {
      const matcher = new RegExp(`^${escapeRegex(alias)}(?:\\s*[:.-]\\s*(.*))?$`, "i");
      const match = trimmed.match(matcher);
      if (match) {
        return {
          definition,
          note: match[1] ? match[1].trim() : ""
        };
      }
    }
  }
  return null;
}

function parsePropertyEntries(value) {
  return String(value || "")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => ({
      text: line,
      children: []
    }));
}

function collectSections(blocks, propertyMap) {
  const sections = new Map();

  walkBlocks(blocks, (block) => {
    const info = findSectionDefinition(getBlockText(block));
    if (!info || sections.has(info.definition.key)) return;
    sections.set(info.definition.key, {
      key: info.definition.key,
      title: info.definition.title,
      note: info.note,
      entries: getBlockChildren(block).map((child) => ({
        text: getBlockText(child),
        children: getBlockChildren(child)
      }))
    });
  });

  for (const definition of SECTION_DEFINITIONS) {
    if (!sections.has(definition.key)) {
      const propertyValue = getProperty(propertyMap, definition.propertyAliases);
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
      if (!current.note) {
        current.note = getProperty(propertyMap, definition.noteAliases);
      }
    }
  }

  return sections;
}

function extractAliasesFromPage(page) {
  const aliases = [];
  const addAliases = (value) => {
    const text = textFromValue(value);
    if (!text) return;
    for (const alias of text.split(/,\s*/)) {
      if (alias.trim()) aliases.push(alias.trim());
    }
  };

  if (page?.properties) {
    addAliases(page.properties.alias);
    addAliases(page.properties.aliases);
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
      for (const alias of extractAliasesFromPage(page)) {
        index.set(normalizeKey(alias), canonical);
      }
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
    if (pageIndexPromise) {
      const existingIndex = await pageIndexPromise;
      existingIndex.set(normalized, directCanonical);
    }
    return directCanonical;
  }

  const index = await buildPageIndex();
  if (index.has(normalized)) {
    return index.get(normalized);
  }

  return "";
}

function renderPageButton(pageName, label) {
  return `<button type="button" class="statblocks-link" data-page="${escapeAttr(pageName)}" data-on-click="openPage">${escapeHtml(label)}</button>`;
}

function renderTokenizedText(text) {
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
      result += pageName ? renderPageButton(pageName, label) : escapeHtml(token);
    } else if (token.startsWith("[")) {
      const mdMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (mdMatch) {
        const label = mdMatch[1].trim();
        const target = mdMatch[2].trim();
        if (/^https?:\/\//i.test(target)) {
          result += `<a class="statblocks-external-link" href="${escapeAttr(target)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
        } else {
          result += renderPageButton(target, label);
        }
      } else {
        result += escapeHtml(token);
      }
    } else {
      result += `<a class="statblocks-external-link" href="${escapeAttr(token)}" target="_blank" rel="noopener noreferrer">${escapeHtml(token)}</a>`;
    }

    lastIndex = match.index + token.length;
    match = pattern.exec(source);
  }

  result += escapeHtml(source.slice(lastIndex));
  return result.replace(/\n/g, "<br>");
}

async function renderSpellBody(text) {
  const source = String(text || "");
  if (!source.trim()) return "";
  if (/\[\[|\]\(|https?:\/\//i.test(source)) {
    return renderTokenizedText(source);
  }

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
    if (pageName) {
      rendered.push(`${escapeHtml(leading)}${renderPageButton(pageName, core)}${escapeHtml(suffix + trailing)}`);
    } else {
      rendered.push(escapeHtml(part));
    }
  }

  return rendered.join("").replace(/\n/g, "<br>");
}

function renderNestedList(children) {
  const items = [];
  for (const child of children || []) {
    const text = getBlockText(child);
    if (!text) continue;
    items.push(`<li>${renderTokenizedText(text)}${renderNestedList(getBlockChildren(child))}</li>`);
  }
  if (!items.length) return "";
  return `<ul class="statblocks-nested-list">${items.join("")}</ul>`;
}

async function enrichEntries(entries, sectionKey) {
  const output = [];
  for (const entry of entries || []) {
    const text = String(entry?.text || "").trim();
    if (!text && !(entry?.children || []).length) continue;

    const parsed = splitNameAndBody(text);
    const entryName = parsed.name;
    const entryBody = parsed.name ? parsed.body : text;
    let linkedNamePage = "";

    if (entryName && !/\[\[|\]\(/.test(entryName)) {
      linkedNamePage = await resolvePageReference(entryName);
    }

    output.push({
      name: entryName,
      linkedNamePage,
      bodyHtml: sectionKey === "spells" ? await renderSpellBody(entryBody) : renderTokenizedText(entryBody),
      nestedHtml: renderNestedList(entry.children)
    });
  }
  return output;
}

function renderSection(section, entries) {
  if (!section && !entries.length) return "";
  const note = section.note ? `<div class="statblocks-section-note">${renderTokenizedText(section.note)}</div>` : "";
  const body = entries
    .map((entry) => {
      const nameHtml = entry.name
        ? `<span class="statblocks-entry-name">${entry.linkedNamePage ? renderPageButton(entry.linkedNamePage, entry.name) : renderTokenizedText(entry.name)}.</span> `
        : "";
      return `<div class="statblocks-entry">${nameHtml}${entry.bodyHtml}${entry.nestedHtml}</div>`;
    })
    .join("");

  return `
    <section class="statblocks-section">
      <div class="statblocks-section-title">${escapeHtml(section.title)}</div>
      ${note}
      ${body}
    </section>
  `;
}

function renderSummaryRow(label, valueHtml) {
  if (!valueHtml) return "";
  return `<div class="statblocks-summary-row"><span class="statblocks-label">${escapeHtml(label)}</span> ${valueHtml}</div>`;
}

function renderAbilityTable(rows) {
  const body = rows
    .map((row) => `
      <tr>
        <td class="statblocks-ability-name">${escapeHtml(ABILITY_NAMES[row.key])}</td>
        <td class="statblocks-ability-score">${escapeHtml(String(row.score))}</td>
        <td class="statblocks-ability-mod">${escapeHtml(formatModifier(row.modifier))}</td>
        <td class="statblocks-ability-save">${escapeHtml(formatModifier(row.save))}</td>
      </tr>
    `)
    .join("");

  return `
    <table class="statblocks-ability-table">
      <thead>
        <tr>
          <th></th>
          <th></th>
          <th>Mod</th>
          <th>Save</th>
        </tr>
      </thead>
      <tbody>
        ${body}
      </tbody>
    </table>
  `;
}

function renderSource(source, sourcePage) {
  if (!source && !sourcePage) return "";
  if (sourcePage) {
    return renderSummaryRow("Source", renderPageButton(sourcePage, source || sourcePage));
  }
  return renderSummaryRow("Source", renderTokenizedText(source));
}

async function buildStatblockModel(pageName) {
  const page = await logseqApi.Editor.getPage(pageName);
  if (!page) {
    return { error: `No page named \"${pageName}\" was found.` };
  }

  const canonicalName = page.originalName || page.name || page.title || pageName;
  const blocks = await logseqApi.Editor.getPageBlocksTree(canonicalName);
  const propertyMap = buildPropertyMap(page, blocks);
  const savesMap = parseSaveMap(getProperty(propertyMap, ["saves", "saving throws", "saving-throws"]));
  const sections = collectSections(blocks, propertyMap);

  const name = getProperty(propertyMap, ["statblock name", "statblock-name", "statblock_name"]) || canonicalName;
  const size = getProperty(propertyMap, ["size"]);
  const type = getProperty(propertyMap, ["type"]);
  const alignment = getProperty(propertyMap, ["alignment"]);

  const abilities = Object.keys(ABILITY_NAMES).map((key) => {
    const raw = getProperty(propertyMap, [key, ABILITY_NAMES[key]]);
    const score = parseNumericModifier(raw);
    const modifier = getAbilityModifier(raw);
    return {
      key,
      score,
      modifier,
      save: savesMap.has(key) ? savesMap.get(key) : modifier
    };
  });

  const groupedAbilityTables = ABILITY_TABLE_GROUPS.map((group) =>
    renderAbilityTable(group.map((key) => abilities.find((ability) => ability.key === key)))
  ).join("");

  const detailsHtml = DETAIL_ROWS
    .map((detail) => renderSummaryRow(detail.label, renderTokenizedText(getProperty(propertyMap, detail.aliases))))
    .join("");

  const initiative = getProperty(propertyMap, ["initiative"]);
  const armorClass = getProperty(propertyMap, ["ac", "armor class", "armor-class"]);
  const hitPoints = getProperty(propertyMap, ["hp", "hit points", "hit-points"]);
  const speed = getProperty(propertyMap, ["speed"]);
  const source = getProperty(propertyMap, ["source"]);
  const sourcePage = getProperty(propertyMap, ["source page", "source-page", "source_page"]);

  const renderedSections = new Map();
  for (const definition of SECTION_DEFINITIONS) {
    const section = sections.get(definition.key);
    if (!section) continue;
    const entries = await enrichEntries(section.entries, definition.key);
    const html = renderSection(section, entries);
    if (html.trim()) {
      renderedSections.set(definition.key, html);
    }
  }

  const leftSections = SECTION_DEFINITIONS
    .filter((definition) => LEFT_COLUMN_SECTIONS.has(definition.key))
    .map((definition) => renderedSections.get(definition.key) || "")
    .filter(Boolean);

  const rightSections = RIGHT_COLUMN_SECTION_ORDER
    .map((key) => renderedSections.get(key) || "")
    .filter(Boolean);

  return {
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

function renderStatblock(model) {
  if (model.error) {
    return `<div class="statblocks-slot"><div class="statblocks-error">${escapeHtml(model.error)}</div></div>`;
  }

  return `
    <div class="statblocks-slot">
      <article class="statblocks-card">
        <div class="statblocks-inner">
          <header class="statblocks-header">
            <button type="button" class="statblocks-title-link" data-page="${escapeAttr(model.canonicalName)}" data-on-click="openPage">${escapeHtml(model.name)}</button>
            ${model.meta ? `<div class="statblocks-meta">${escapeHtml(model.meta)}</div>` : ""}
          </header>
          <div class="statblocks-rule"></div>
          <div class="statblocks-body">
            <div class="statblocks-column statblocks-left">
              ${renderSummaryRow("AC", renderTokenizedText(model.armorClass))}
              ${renderSummaryRow("Initiative", renderTokenizedText(model.initiative))}
              ${renderSummaryRow("HP", renderTokenizedText(model.hitPoints))}
              ${renderSummaryRow("Speed", renderTokenizedText(model.speed))}
              <div class="statblocks-abilities">${model.groupedAbilityTables}</div>
              ${model.detailsHtml}
              ${model.leftSectionsHtml}
              ${model.sourceHtml}
            </div>
            <div class="statblocks-column statblocks-right">
              ${model.rightSectionsHtml}
            </div>
          </div>
        </div>
      </article>
    </div>
  `;
}

async function insertStarterBlocks() {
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

function getRendererTarget(argumentsList) {
  const macroName = String(argumentsList?.[0] || "").replace(/^:/, "").trim().toLowerCase();
  if (!MACRO_NAMES.has(macroName)) return null;
  return (argumentsList || []).slice(1).join(",").trim();
}

async function renderMacro(event) {
  const args = event?.payload?.arguments || [];
  const target = getRendererTarget(args);
  if (target === null) return;

  const currentPage = await logseqApi.Editor.getCurrentPage();
  const currentPageName = currentPage?.originalName || currentPage?.name || currentPage?.title || "";
  const pageName = target || currentPageName;
  const model = pageName
    ? await buildStatblockModel(pageName)
    : { error: "Statblocks could not determine which page to render." };

  logseqApi.provideUI({
    key: `statblocks-${event.slot}`,
    slot: event.slot,
    reset: true,
    template: renderStatblock(model)
  });
}

async function loadStyles() {
  const response = await fetch("./styles.css");
  const styles = await response.text();
  logseqApi.provideStyle(`${styles}\n${STYLES_SLOT_HELPERS}`);
}

async function main() {
  await loadStyles();

  logseqApi.provideModel({
    async openPage(event) {
      const pageName = event?.dataset?.page;
      if (!pageName) return;
      logseqApi.App.pushState("page", { name: pageName });
    }
  });

  logseqApi.Editor.registerSlashCommand("Statblocks: Insert renderer", async () => {
    await logseqApi.Editor.insertAtEditingCursor("{{renderer :statblocks}}");
  });

  logseqApi.Editor.registerSlashCommand("Statblocks: Insert starter blocks", insertStarterBlocks);

  logseqApi.App.registerCommandPalette(
    {
      key: "statblocks-insert-renderer",
      label: "Statblocks: Insert renderer"
    },
    async () => {
      await logseqApi.Editor.insertAtEditingCursor("{{renderer :statblocks}}");
    }
  );

  logseqApi.App.registerCommandPalette(
    {
      key: "statblocks-insert-starter-blocks",
      label: "Statblocks: Insert starter blocks"
    },
    insertStarterBlocks
  );

  logseqApi.App.onCurrentGraphChanged(() => {
    pageIndexPromise = null;
  });

  logseqApi.App.onGraphAfterIndexed(() => {
    pageIndexPromise = null;
  });

  logseqApi.App.onMacroRendererSlotted(async (event) => {
    try {
      await renderMacro(event);
    } catch (error) {
      console.error("[statblocks] render error", error);
      logseqApi.provideUI({
        key: `statblocks-${event.slot}`,
        slot: event.slot,
        reset: true,
        template: "<div class=\"statblocks-slot\"><div class=\"statblocks-error\">Statblocks could not render this creature.</div></div>"
      });
    }
  });
}

if (!logseqApi) {
  console.error("Logseq API was not found.");
} else {
  logseqApi.ready(main).catch((error) => console.error("[statblocks] bootstrap error", error));
}

