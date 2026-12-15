# Moonstone — Combat Demo

A first playable slice of **Moonstone**, a forging-focused roguelike dungeon crawler. You play a hooded wanderer whose cloak color you can change. (The Geodling rock creature is shelved for now; his art is still in `src/sprites.js`.)

**Play:** https://zen2ns.github.io/moonstone-game/

## Controls
| Input | Action |
|---|---|
| WASD | Move |
| Left click | **Tap**: your weapon's attack. **Hold**: its charged special (shield: block) |
| Right click | Magic (coming soon) |
| Space | Dash (you can't be hit while dashing) |
| I / Tab | Inventory: click a weapon or armor piece to equip it |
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

## Armor
Wear a helmet, chestplate and boots (I / Tab, click to wear). Each piece blocks a share of damage; heavier armor slows you a little (dash is unaffected). With no helmet you wear your hood; a helmet replaces it.

| Piece | Light (leather) | Medium (chainmail) | Heavy (plate) |
|---|---|---|---|
| Helmet | Leather Cap: 3% | Chain Coif: 6% | Iron Helm: 9% |
| Chest | Leather Vest: 5% | Chain Hauberk: 10% | Plate Cuirass: 15% |
| Boots | Leather Boots: 2%, +3% speed | Chain Greaves: 5% | Iron Sabatons: 7% |

Two accessory slots are placeholders for now.

## What's in this demo
- One arena per room, with 3 waves of enemies. Each new room adds more enemies and makes them tougher.
- Enemies: **Slag Mite** (lunges at you), **Voidglass Spitter** (shoots shards at range), **Slag Brute** (a ground slam that breaks your guard; parry it or dash out).
- Enemies drop materials (Slag, Voidglass, Magma Core) that will feed the forging system later.

## Project layout
- `src/weapons.js`: every weapon's moves and numbers, plus equip rules. **Start here to tune combat.**
- `src/player.js`: movement, dash, and running weapon actions (swings, smashes, charges, arrows, block/parry).
- `src/enemies.js`: enemy AI, projectiles, material drops.
- `src/armor.js`: armor pieces, protection and speed.
- `src/ui.js`: inventory screen and weapon HUD.
- `src/room.js`: room art, waves, chest and door.
- `src/sprites.js`: all pixel art (text grids and generated weapons).
- `src/fx.js`, `src/sfx.js`: slashes, particles, damage numbers, banners, synthesized sounds.

No build step. To run it locally, serve the folder with any static web server (ES modules don't load from `file://`).
