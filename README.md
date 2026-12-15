# Moonstone — Combat Demo

A first playable slice of **Moonstone**, a forging-focused roguelike dungeon crawler. You play a hooded wanderer whose cloak color you can change. (The Geodling rock creature is shelved for now; his art is still in `src/sprites.js`.)

**Play:** https://zen2ns.github.io/moonstone-game/

## Controls
| Input | Action |
|---|---|
| WASD | Move |
| Left click | **Tap**: your weapon's attack. **Hold**: its charged special (shield: block) |
| Right click / E | Cast your rune skills |
| Space | Dash (you can't be hit while dashing) |
| I / Tab | Inventory: click a weapon or armor piece to equip it |
| F | Use a forge (craft, upgrade, scrap) |
| 1–6 | Change your cloak color |
| Esc | Pause / controls · M: mute |

## Weapons
You carry one weapon, and everything is on left click. Every weapon has a 3-hit combo: keep tapping to go hit 1, 2, then a bigger 3rd hit. Stop tapping and it starts over.

| Weapon | Tap | Hold |
|---|---|---|
| Light Sword | Slash, backslash, big slash | Charge a spin slash |
| Twin Daggers | Stab, stab, double slash | Charge a stab that dashes through enemies |
| Shield | Shove, shove, big slam | Block; raise it just as a hit lands to **parry** |
| Greatsword | Sweep, backsweep, huge cleave | Charge a spinning slash |
| Big Hammer | Swing, backswing, stunning overhead smash | Charge a ground slam |
| Bow | Arrow, arrow, spread of three | Draw a power shot (pierces when full) |
| Spear | Thrust, thrust, wide sweep | Charge a long piercing thrust that drives you forward |
| Gauntlets | Jab, jab, uppercut (stuns) | Charge a power punch that fires a shockwave |
| Glaive | Throw, throw, a big throw that hovers and grinds (it always flies back to you; tap to recall early) | Charge a throw that ricochets between enemies |
| Scythe | Reap, reap, a spinning reap that pulls enemies in | Charge a reap that sends a crescent wave flying |
| Flail | Swing, swing, stunning overhead slam | Whirl the ball around you while you walk |

## Armor
Wear a helmet, chestplate and boots (I / Tab, click to wear). Each piece blocks a share of damage; heavier armor slows you a little (dash is unaffected). With no helmet you wear your hood; a helmet replaces it.

| Piece | Light (leather) | Medium (chainmail) | Heavy (plate) |
|---|---|---|---|
| Helmet | Leather Cap: 3% | Chain Coif: 6% | Iron Helm: 9% |
| Chest | Leather Vest: 5% | Chain Hauberk: 10% | Plate Cuirass: 15% |
| Boots | Leather Boots: 2%, +3% speed | Chain Greaves: 5% | Iron Sabatons: 7% |

Two special sets:

| Piece | Arcane (Mystic cloth) | Lunar (Moonsilver) |
|---|---|---|
| Helmet | Mystic Hood: 2%, +2% speed, rune cooldowns -6% | Moonsilver Helm: 8%, -1% speed |
| Chest | Mystic Robe: 4%, +2% speed, rune cooldowns -10% | Moonsilver Plate: 13%, -2% speed |
| Boots | Mystic Slippers: 1%, +4% speed, rune cooldowns -4% | Moonsilver Greaves: 6% |

Two accessory slots are placeholders for now.

## Rune skills
Rune stones give you magic skills. Equip one in the **Right-click** slot and one in the **E** slot (inventory: click a rune for the right-click slot, right-click it for the E slot). Each skill has a cooldown shown in the corner HUD. For now you start with every rune; later they're found and forged (and upgraded at the forge).

| Rune | Element | Cooldown | What it does |
|---|---|---|---|
| Ember Nova | Ember | 7s | Ring of fire around you; burns |
| Firebolt | Ember | 3s | Fireball that explodes and burns |
| Frost Lance | Frost | 4s | Piercing ice spear; chills (slows) |
| Glacial Burst | Frost | 10s | Freezes nearby enemies in ice |
| Chain Lightning | Storm | 5s | Jumps through up to 5 enemies |
| Thunderstorm | Storm | 11s | 6 lightning strikes on nearby enemies |
| Moonblink | Moon | 5s | Blink toward the cursor, cutting through enemies |
| Starfall | Moon | 9s | Falling star at the cursor; huge hit, stuns |
| Lunar Blades | Moon | 13s | Three blades orbit you for 6s |
| Gale Burst | Gale | 5s | Wind cone: throws enemies back, reflects projectiles |
| Venom Cloud | Venom | 11s | Poison cloud that slows, 5s |
| Earthsplitter | Stone | 6s | Line of stone spikes toward the cursor |

## Forging
Every room has a **forge** (top left). Walk up to it and press **F**. The game pauses while the menu is open.

- **Craft**: forge new weapons, armor and runes from a recipe list (cost shown; red = not enough).
- **Upgrade**: pick an item, click materials to put 2-6 of them on the table, then **Forge Upgrade**. You're offered **3 upgrades** based on what you put in; pick one. More materials = better odds of **Rare** and **Epic** upgrades. Weapons hold 4 upgrades, armor and runes 3.
- **Scrap**: break gear down for a small part of its recipe back.

Materials: **Wood, Stone, Metal, Leather, String**, plus an **essence** for each element (Fire, Ice, Lightning, Moon, Wind, Poison, Earth). For now, the **developer chest** (top right of every room, blue label) gives you a big pile of everything; enemies don't drop materials yet.

| Material | On a weapon | On armor | On a rune |
|---|---|---|---|
| Metal | damage, knockback | protection | damage |
| Wood | attack speed, reach | max HP | cooldown |
| Stone | 3rd-hit damage | max HP + protection | area |
| Leather | faster charge | protection + speed, dash cooldown | cooldown + damage |
| String | charged damage, reach | speed, dash cooldown | damage + area |
| Essence | that element on your hits (burn, chill, poison, chain lightning, moon burst, quake, wind) | **Ward** (resist it), **Shell** (burst back when hit) or **Attuned** (boost that element) | its own element: much stronger; another element: adds that effect |

## What's in this demo
- One arena per room, with 3 waves of enemies. Each new room adds more enemies and makes them tougher.
- Enemies: **Slag Mite** (lunges at you), **Voidglass Spitter** (shoots shards at range), **Slag Brute** (a ground slam that breaks your guard; parry it or dash out).
- Enemies drop materials (Slag, Voidglass, Magma Core) that will feed the forging system later.

## Project layout
- `src/weapons.js`: every weapon's moves and numbers, plus equip rules. **Start here to tune combat.**
- `src/player.js`: movement, dash, and running weapon actions (swings, smashes, charges, arrows, block/parry).
- `src/enemies.js`: enemy AI, projectiles, material drops.
- `src/armor.js`: armor pieces, protection and speed.
- `src/skills.js`: rune skills, spell effects and enemy statuses (burn, chill, freeze).
- `src/forge.js`: forge menu, recipes, upgrade pools and rolling, scrapping.
- `src/materials.js`: forging materials and the developer chest loot.
- `src/ui.js`: inventory screen and weapon HUD.
- `src/room.js`: room art, waves, chest and door.
- `src/sprites.js`: all pixel art (text grids and generated weapons).
- `src/fx.js`, `src/sfx.js`: slashes, particles, damage numbers, banners, synthesized sounds.

No build step. To run it locally, serve the folder with any static web server (ES modules don't load from `file://`).
