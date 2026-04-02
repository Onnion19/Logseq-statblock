import { characterCompactRenderer, characterRenderer } from "./character/implementation.js";
import { monsterRenderer } from "./monster/implementation.js";
import { spellRenderer } from "./spell/implementation.js";
import { weaponRenderer } from "./weapon/implementation.js";
import {
  clearRendererCaches,
  configureRendererCore,
  insertRendererMacro,
  loadSharedStyles,
  renderMacroEvent,
} from "./shared/renderer-core.js";
import { normalizePageNameInput } from "./shared/utils.js";

const logseqApi = window.logseq || window.parent?.logseq;
const renderers = [monsterRenderer, spellRenderer, weaponRenderer, characterRenderer, characterCompactRenderer];

/**
 * Registers slash commands and command palette entries for every renderer type.
 *
 * Prerequisite: `configureRendererCore` must be called before starter commands run.
 */
function registerCommands() {
  for (const renderer of renderers) {
    logseqApi.Editor.registerSlashCommand(renderer.commands.slashRendererLabel, () => insertRendererMacro(renderer.rendererMacro));
    logseqApi.App.registerCommandPalette(renderer.commands.paletteRenderer, () => insertRendererMacro(renderer.rendererMacro));

    if (renderer.commands.slashStarterLabel) {
      logseqApi.Editor.registerSlashCommand(renderer.commands.slashStarterLabel, renderer.insertStarterBlocks);
    }

    if (renderer.commands.paletteStarter) {
      logseqApi.App.registerCommandPalette(renderer.commands.paletteStarter, renderer.insertStarterBlocks);
    }
  }
}

/**
 * Boots the plugin, wires the renderer core, and attaches Logseq hooks.
 */
async function main() {
  configureRendererCore(logseqApi);
  await loadSharedStyles();

  logseqApi.provideModel({
    /**
     * Navigates to a page referenced by a rendered internal link.
     */
    async openPage(event) {
      const dataset = event?.dataset || event?.target?.dataset || event?.currentTarget?.dataset || {};
      const pageName = normalizePageNameInput(dataset.page || event?.page || event?.name);
      if (!pageName) return;
      await logseqApi.App.pushState("page", { name: pageName });
    },
  });

  logseqApi.App.onMacroRendererSlotted((event) => {
    renderMacroEvent(event, renderers).catch((error) => console.error("[statblocks] render error", error));
  });

  registerCommands();

  if (logseqApi.DB?.onChanged) logseqApi.DB.onChanged(() => clearRendererCaches());
  if (logseqApi.App?.onCurrentGraphChanged) logseqApi.App.onCurrentGraphChanged(() => clearRendererCaches());

  console.log("[statblocks] loaded");
}

if (!logseqApi) {
  console.error("[statblocks] Logseq API not found.");
} else {
  logseqApi.ready(main).catch((error) => console.error("[statblocks] failed to load", error));
}
