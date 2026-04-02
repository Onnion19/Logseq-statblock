/**
 * Template layout configuration for adding a new card type.
 *
 * This file should stay declarative:
 * - field order
 * - section order
 * - optional layout flags
 *
 * Keep parsing logic out of this module. The implementation file should read
 * data and then consume these layout settings while rendering.
 */
export const TEMPLATE_LAYOUT = {
  /**
   * Optional presentation flags that your implementation can read while
   * rendering. Rename or remove these if your new card type does not need them.
   */
  mediaPlacement: "afterHeader",

  /**
   * The compact metadata grid shown near the top of the card.
   * Each `key` must match a field produced by `buildFieldValues(...)`
   * in `implementation.js`.
   */
  fieldOrder: [
    { key: "fieldOne", label: "Field One" },
    { key: "fieldTwo", label: "Field Two" },
    { key: "fieldThree", label: "Field Three" },
  ],

  /**
   * The lower prose sections in the order they should appear.
   * Each entry must match a section key from `SECTION_DEFINITIONS`
   * in `implementation.js`.
   */
  sectionOrder: ["description", "notes"],
};
