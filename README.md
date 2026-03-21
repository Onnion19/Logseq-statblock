# Statblocks

Render D&D-style creature statblocks inside Logseq with clickable internal references.

## Usage

On a creature page:

```text
{{renderer :statblocks}}
```

From another page:

```text
{{renderer :statblocks, Dragon Turtle}}
```

## Data format

Use page properties for core numbers:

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
- Actions
  - Multiattack. The dragon makes three Bite attacks. It can replace one attack with a Tail attack.
  - Bite. Melee Attack Roll: +13, reach 15 ft. Hit: 23 (3d10 + 7) piercing damage.
  - Steam Breath (Recharge 5-6). Constitution Saving Throw: DC 19, each creature in a 60-foot cone. Failure: 56 (16d6) fire damage.
```

## Linking references

Use explicit page links when you want guaranteed click-through behavior:

- `[[Light]]`
- `[[Spells/Light|Light]]`
- `[[Darkvision]]`
- `[[Prone]]`

Spell lists also try to auto-link exact page names like `Light, Mage Hand`, but explicit links are the safest option.
