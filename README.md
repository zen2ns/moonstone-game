# Moonstone — Combat Demo

A first playable slice of **Moonstone**, a forging-focused roguelike dungeon crawler. You play a hooded wanderer whose cloak color you can change. (The Geodling rock creature is shelved for now; his art is still in `src/sprites.js`.)

**Play:** https://zen2ns.github.io/moonstone-game/

## Controls
| Input | Action |
|---|---|
| WASD | Move |
| Left click | Left-hand weapon (attacks; a shield there blocks) |
| Right click | Right-hand weapon. If your left hand already attacks, this uses the right weapon's special move (dagger lunge, sword spin). Shield = block. Two-handed weapons: their special move |
| Space | Dash (you can't be hit while dashing) |
| I / Tab | Inventory: left click puts a weapon in your left hand, right click in your right hand; click armor to wear it |
| Q / E / C | Armor skills (helmet / chest / boots) |
| 1–6 | Change your cloak color |
| Esc | Pause / controls · M: mute |

## Weapons
Any one-handed item can go in either hand (e.g. Light Sword + Dagger). Two-handed weapons fill both hands. You can't move while attacking, charging or drawing the bow.

| Weapon | Hands | Left click | Right click |
|---|---|---|---|
| Light Sword | 1 | 3-hit slash combo | Spin slash |
| Dagger | 1 | Very fast stabs | Lunge stab through enemies |
| Shield | 1 | — | Block; raise it just in time to **parry** |
| Greatsword | 2 | Heavy, wide sweeping slashes | Hold to charge a spinning slash |
| Big Hammer | 2 | Overhead smash: area hit that stuns | Hold to charge a ground slam |
| Bow | 2 | Quick shot after a short draw (hold to keep firing) | Hold to draw a power shot (pierces when full) |

## Armor
Wear a helmet, chestplate and boots (I / Tab, click to wear). Each piece blocks a share of damage; heavier armor slows you a little (dash is unaffected). Some pieces give a skill: helmet = **Q**, chest = **E**, boots = **C**.

| Piece | Light (leather) | Medium (chainmail) | Heavy (plate) |
|---|---|---|---|
| Helmet | Leather Cap: 3% | Chain Coif: 6%, **Q Battle Cry** (stun nearby enemies 0.5s) | Iron Helm: 9% |
| Chest | Leather Vest: 5%, **E Second Wind** (heal 10) | Chain Hauberk: 10% | Plate Cuirass: 15%, **E Bulwark** (50% less damage for 3s) |
| Boots | Leather Boots: 2%, +3% speed, **C Quickstep** (dash refresh + 30% speed) | Chain Greaves: 5% | Iron Sabatons: 7%, **C Stomp** (8 damage + knockback) |

Two accessory slots are placeholders for now.

## What's in this demo
- One arena per room, with 3 waves of enemies. Each new room adds more enemies and makes them tougher.
- Enemies: **Slag Mite** (lunges at you), **Voidglass Spitter** (shoots shards at range), **Slag Brute** (a ground slam that breaks your guard; parry it or dash out).
- Enemies drop materials (Slag, Voidglass, Magma Core) that will feed the forging system later.

## Project layout
- `src/weapons.js`: every weapon's moves and numbers, plus equip rules. **Start here to tune combat.**
- `src/player.js`: movement, dash, and running weapon actions (swings, smashes, charges, arrows, block/parry).
- `src/enemies.js`: enemy AI, projectiles, material drops.
- `src/armor.js`: armor pieces, protection, speed and Q/E/C skills.
- `src/ui.js`: inventory screen and weapon / skill HUD.
- `src/room.js`: room art, waves, chest and door.
- `src/sprites.js`: all pixel art (text grids and generated weapons).
- `src/fx.js`, `src/sfx.js`: slashes, particles, damage numbers, banners, synthesized sounds.

No build step. To run it locally, serve the folder with any static web server (ES modules don't load from `file://`).
