# Moonstone — Combat Demo

A first playable slice of **Moonstone**, a forging-focused roguelike dungeon crawler. You play a **Geodling**: a small rock creature with a cracked-open crystal core whose color you can customize.

**Play:** https://zen2ns.github.io/geodling-combat-demo/

## Controls
| Input | Action |
|---|---|
| WASD | Move |
| Left click | Main-hand weapon attack |
| Right click | Off-hand item (shield block, dagger lunge), or your weapon's own special move if the off hand is empty or you hold a two-handed weapon |
| Space | Dash (you can't be hit while dashing) |
| I / Tab | Inventory: equip weapons (left click = main hand, right click = off hand) |
| 1–6 | Change your crystal color |
| Esc | Pause / controls · M: mute |

## Weapons
| Weapon | Hands | Left click | Right click |
|---|---|---|---|
| Light Sword | 1 | 3-hit slash combo | Spin slash (off hand empty) |
| Dagger | 1 | Very fast stabs | Lunge stab through enemies |
| Shield | Off hand | — | Block; raise it just in time to **parry** |
| Greatsword | 2 | Heavy, wide sweeping slashes | Hold to charge a spinning slash |
| Big Hammer | 2 | Overhead smash: area hit that stuns | Hold to charge a ground slam |
| Bow | 2 | Quick shots (hold to keep firing) | Hold to draw a power shot (pierces when full) |

Armor (helmet, chestplate, boots) and two accessory slots are shown in the inventory as placeholders.

## What's in this demo
- One arena per room, with 3 waves of enemies. Each new room adds more enemies and makes them tougher.
- Enemies: **Slag Mite** (lunges at you), **Voidglass Spitter** (shoots shards at range), **Slag Brute** (a ground slam that breaks your guard; parry it or dash out).
- Enemies drop materials (Slag, Voidglass, Magma Core) that will feed the forging system later.

## Project layout
- `src/weapons.js`: every weapon's moves and numbers, plus equip rules. **Start here to tune combat.**
- `src/player.js`: movement, dash, and running weapon actions (swings, smashes, charges, arrows, block/parry).
- `src/enemies.js`: enemy AI, projectiles, material drops.
- `src/ui.js`: inventory screen and weapon HUD.
- `src/room.js`: room art, waves, chest and door.
- `src/sprites.js`: all pixel art (text grids and generated weapons).
- `src/fx.js`, `src/sfx.js`: slashes, particles, damage numbers, banners, synthesized sounds.

No build step. To run it locally, serve the folder with any static web server (ES modules don't load from `file://`).
