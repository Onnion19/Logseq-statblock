# Statblocks

Render D&D-style creature statblocks, spell cards, and weapon cards inside Logseq with clickable internal references.

## Macros

On the current creature page:

```text
{{renderer :statblocks}}
```

From another page:

```text
{{renderer :statblocks, Dragon Turtle}}
```

On the current spell page:

```text
{{renderer :spellblocks}}
```

From another page:

```text
{{renderer :spellblocks, Fireball}}
```

On the current weapon page:

```text
{{renderer :weaponblocks}}
```

From another page:

```text
{{renderer :weaponblocks, Emberfang Blade}}
```

The plugin accepts both singular and plural macro names:

- `statblock` / `statblocks`
- `spellblock` / `spellblocks`
- `weaponblock` / `weaponblocks`

## Creature format

Use page properties for the core numbers:

```text
statblock-name:: Dragon Turtle
size:: Gargantuan
type:: dragon
alignment:: neutral
ac:: 20
initiative:: +6 (16)
hp:: 356 (23d20 + 115)
speed:: 20 ft., swim 50 ft.
str:: 25
dex:: 10
con:: 20
int:: 10
wis:: 12
cha:: 12
saves:: Str +7, Con +11, Wis +7, Cha +1
resistances:: Fire
senses:: [[Darkvision]] 120 ft., passive Perception 11
languages:: Draconic, Primordial (Aquan)
challenge:: 17 (XP 18,000; PB +6)
source:: [[Monster Manual]]
```

Then add section blocks:

```text
- Traits
  - Amphibious. The dragon can breathe air and water.
- Spells
  - At will: [[Light]], [[Mage Hand]]
- Actions
  - Multiattack. The dragon makes three Bite attacks. It can replace one attack with a Tail attack.
  - Bite. Melee Attack Roll: +13, reach 15 ft. Hit: 23 (3d10 + 7) piercing damage.
  - Steam Breath (Recharge 5-6). Constitution Saving Throw: DC 19, each creature in a 60-foot cone. Failure: 56 (16d6) fire damage.
- {{renderer :statblocks}}
```

## Spell format

Use page properties for the compact top grid:

```text
spell-name:: Fireball
level:: 3rd
casting-time:: 1 action
range:: 150 ft.
area:: 20-ft. radius sphere
components:: V, S, M (a tiny ball of bat guano and sulfur)
duration:: Instantaneous
school:: Evocation
attack-save:: DEX save
damage:: 8d6 fire
classes:: [[Sorcerer]], [[Wizard]]
source:: [[Player's Handbook]]
```

Then add the prose sections as blocks:

```text
- Description
  - A bright streak flashes from your pointing finger to a point you choose within range and blossoms with a low roar into an explosion of flame.
  - Each creature in a 20-foot-radius sphere centered on that point must make a Dexterity saving throw. A target takes 8d6 [[Fire]] damage on a failed save, or half as much damage on a successful one.
- At Higher Levels
  - When you cast this spell using a spell slot of 4th level or higher, the damage increases by 1d6 for each slot level above 3rd.
- Classes
  - [[Sorcerer]], [[Wizard]]
- Notes
  - The fire spreads around corners. It ignites flammable objects in the area that aren’t being worn or carried.
- {{renderer :spellblocks}}
```

## Spell damage field

`damage` is a single authored string. The renderer shows it as written.

Supported examples:

- `8d6 fire`
- `3d10 lightning + 5`
- `2d8 cold + 1d6 radiant`
- `8d6 fire; half on save`

## Linking references

Use explicit internal page links when you want guaranteed click-through behavior:

- `[[Light]]`
- `[[Spells/Light|Light]]`
- `[[Darkvision]]`
- `[[Prone]]`
- `[[Counterspell]]`

Spell lists also try to auto-link exact page names like `Light, Mage Hand`, but explicit links are still the safest option.

## Weapon format

Use page properties for the core weapon card:

```text
weapon-name:: Emberfang Blade
image:: ../assets/emberfang-blade.png
weapon-type:: Martial melee weapon
attribute:: STR, DEX
damage:: 1d8
damage-type:: slashing
properties:: versatile (1d10), finesse
magical-effects:: Spend 1 charge to deal an extra 2d6 [[Fire]] damage on hit.
charges:: 3
recharge:: Regains all charges on a long rest.
source:: [[Dungeon Master's Guide]]
```

Then add the prose sections as blocks:

```text
- Description
  - A blackened steel sword etched with ember-red runes. The blade is warm to the touch even when sheathed.
  - The weapon can be used with either Strength or Dexterity, making it a good test case for versatile attribute support.
- Notes
  - If all charges are spent, the blade becomes nonmagical until it finishes a long rest.
- {{renderer :weaponblocks}}
```

## Weapon fields

The weapon renderer is page-property-first and supports these main fields:

- `weapon-name`
- `image`
- `weapon-type`
- `attribute` or `attributes`
- `damage`
- `damage-type`
- `properties`
- `magical-effects`
- `charges`
- `recharge`
- `source`

The `image` field can be a direct path/URL or markdown image syntax such as `![Emberfang](../assets/emberfang-blade.png)`.
