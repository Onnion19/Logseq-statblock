/**
 * Normalizes a property or alias key for case-insensitive lookups.
 */
export function normalizeKey(value) {
  return String(value || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "");
}

/**
 * Escapes HTML text for safe insertion into rendered markup.
 */
export function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Escapes an HTML attribute value.
 */
export function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, "&#96;");
}

/**
 * Converts Logseq property values into compact displayable text.
 */
export function textFromValue(value) {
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

/**
 * Reads a block's visible text regardless of the exact Logseq shape.
 */
export function getBlockText(block) {
  return String(block?.content || block?.title || "").trim();
}

/**
 * Returns only object children from a block tree node.
 */
export function getBlockChildren(block) {
  if (!Array.isArray(block?.children)) return [];
  return block.children.filter((child) => child && typeof child === "object" && !Array.isArray(child));
}

/**
 * Checks whether a block text matches one of the provided aliases.
 */
export function matchesBlockAlias(text, aliases) {
  const normalizedText = normalizeKey(text);
  return (aliases || []).some((alias) => normalizeKey(alias) === normalizedText);
}

/**
 * Finds a top-level block whose text matches one of the provided aliases.
 */
export function findTopLevelBlock(blocks, aliases) {
  return (blocks || []).find((block) => matchesBlockAlias(getBlockText(block), aliases)) || null;
}

/**
 * Finds a direct child block whose text matches one of the provided aliases.
 */
export function findChildBlock(block, aliases) {
  return getBlockChildren(block).find((child) => matchesBlockAlias(getBlockText(child), aliases)) || null;
}

/**
 * Walks a Logseq block tree depth-first.
 */
export function walkBlocks(blocks, visitor) {
  for (const block of blocks || []) {
    if (!block || typeof block !== "object" || Array.isArray(block)) continue;
    visitor(block);
    walkBlocks(getBlockChildren(block), visitor);
  }
}

/**
 * Escapes a string so it is safe to use in a regular expression.
 */
export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Splits a statblock-style entry into a title and body when possible.
 */
export function splitNameAndBody(text) {
  const trimmed = String(text || "").trim();
  const match = trimmed.match(/^(.+?)(?:\.\s+|:\s+)(.+)$/s);
  if (!match) return { name: "", body: trimmed };
  return { name: match[1].trim(), body: match[2].trim() };
}

/**
 * Extracts the first signed or unsigned integer from a text value.
 */
export function parseNumericModifier(text) {
  const match = String(text || "").match(/[+-]?\d+/);
  return match ? Number(match[0]) : 0;
}

/**
 * Formats a numeric modifier using D&D-style signs.
 */
export function formatModifier(value) {
  const number = Number(value);
  const safeNumber = Number.isNaN(number) ? 0 : number;
  return safeNumber >= 0 ? `+${safeNumber}` : `${safeNumber}`;
}

/**
 * Computes an ability modifier from a score string.
 */
export function getAbilityModifier(scoreText) {
  const score = parseNumericModifier(scoreText);
  return Math.floor((score - 10) / 2);
}

/**
 * Builds a normalized property map from page properties and inline `key:: value` blocks.
 *
 * Prerequisite: `blocks` must be a Logseq page blocks tree.
 */
export function buildPropertyMap(page, blocks) {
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

/**
 * Builds a normalized property map from a dedicated block subtree only.
 */
export function buildPropertyMapFromBlocks(blocks) {
  return buildPropertyMap(null, blocks);
}

/**
 * Looks up the first matching property value from a normalized property map.
 *
 * Prerequisite: `propertyMap` should be created by `buildPropertyMap`.
 */
export function getProperty(propertyMap, aliases) {
  for (const alias of aliases) {
    const value = propertyMap.get(normalizeKey(alias));
    if (value) return value;
  }
  return "";
}

/**
 * Parses a saving throw summary like `Str +4, Wis +2` into a keyed map.
 */
export function parseSaveMap(text) {
  const source = String(text || "");
  const map = new Map();
  const patterns = [
    { key: "str", pattern: /(?:^|,|;)\s*(?:str|strength)\s*([+-]\d+)/gi },
    { key: "dex", pattern: /(?:^|,|;)\s*(?:dex|dexterity)\s*([+-]\d+)/gi },
    { key: "con", pattern: /(?:^|,|;)\s*(?:con|constitution)\s*([+-]\d+)/gi },
    { key: "int", pattern: /(?:^|,|;)\s*(?:int|intelligence)\s*([+-]\d+)/gi },
    { key: "wis", pattern: /(?:^|,|;)\s*(?:wis|wisdom)\s*([+-]\d+)/gi },
    { key: "cha", pattern: /(?:^|,|;)\s*(?:cha|charisma)\s*([+-]\d+)/gi },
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

/**
 * Finds a section definition that matches a block heading.
 */
export function findSectionDefinition(text, definitions) {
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

/**
 * Converts a multi-line property value into synthetic section entries.
 */
export function parsePropertyEntries(value) {
  return String(value || "")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => ({ text: line, children: [] }));
}

/**
 * Collects section content from matching headings, optionally allowing property fallback.
 *
 * Prerequisite: section definitions must expose `key`, `title`, `aliases`, and property aliases.
 */
export function collectSections(blocks, propertyMap, definitions, options = {}) {
  const { topLevelOnly = false, allowPropertyFallback = true } = options;
  const sections = new Map();

  const handleBlock = (block) => {
    const info = findSectionDefinition(getBlockText(block), definitions);
    if (!info || sections.has(info.definition.key)) return;
    sections.set(info.definition.key, {
      key: info.definition.key,
      title: info.definition.title,
      note: info.note,
      entries: getBlockChildren(block).map((child) => ({
        text: getBlockText(child),
        children: getBlockChildren(child),
      })),
    });
  };

  if (topLevelOnly) {
    for (const block of blocks || []) handleBlock(block);
  } else {
    walkBlocks(blocks, handleBlock);
  }

  for (const definition of definitions) {
    if (!sections.has(definition.key) && allowPropertyFallback) {
      const propertyValue = getProperty(propertyMap, definition.propertyAliases || []);
      if (propertyValue) {
        sections.set(definition.key, {
          key: definition.key,
          title: definition.title,
          note: definition.noteAliases ? getProperty(propertyMap, definition.noteAliases) : "",
          entries: parsePropertyEntries(propertyValue),
        });
      }
    } else if (sections.has(definition.key) && definition.noteAliases) {
      const current = sections.get(definition.key);
      if (!current.note) current.note = getProperty(propertyMap, definition.noteAliases);
    }
  }

  return sections;
}

/**
 * Extracts aliases from a page object for later reference resolution.
 */
export function extractAliasesFromPage(page) {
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

/**
 * Converts a configured image field into a raw image source.
 */
export function extractImageSource(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  const markdownMatch = text.match(/^!\[[^\]]*\]\(([^)]+)\)$/);
  return markdownMatch ? markdownMatch[1].trim() : text;
}

/**
 * Normalizes arbitrary page-name input before routing navigation.
 */
export function normalizePageNameInput(value) {
  return String(value || "").trim();
}
