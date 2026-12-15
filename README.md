# Geodling — Combat Demo

A first playable slice of a forging-focused roguelike dungeon crawler. You play a **Geodling**: a small rock creature with a cracked-open crystal core whose color you can customize.

**Play:** https://zen2ns.github.io/geodling-combat-demo/

## Controls
| Input | Action |
|---|---|
| WASD | Move |
| Left click | Sword: keep clicking for a 3-hit combo (the 3rd hit is a heavy finisher) |
| Right click | Shield block. Raise it right before a hit to **parry** (stuns enemies, reflects shots) |
| Space | Dash (you can't be hit while dashing) |
| 1–6 | Change your crystal color |
| Esc | Pause / controls · M: mute |

## What's in this demo
- One arena per room, with 3 waves of enemies. Each new room adds more enemies and makes them tougher.
- Enemies: **Slag Mite** (lunges at you), **Voidglass Spitter** (shoots shards at range), **Slag Brute** (a ground slam that breaks your guard; parry it or dash out).
- Enemies drop materials (Slag, Voidglass, Magma Core) that will feed the forging system later.
- A reward chest when you clear a room; leave through the north door.

## Project layout
- `src/player.js`: movement, combo, block/parry, dash. `TUNING` and `SWINGS` at the top hold the combat feel numbers.
- `src/enemies.js`: enemy AI, projectiles, material drops.
- `src/room.js`: room art, waves, chest and door.
- `src/sprites.js`: all pixel art, drawn as text grids (edit them to change the art).
- `src/fx.js`, `src/sfx.js`: particles, damage numbers, banners, synthesized sounds.

No build step. To run it locally, serve the folder with any static web server (ES modules don't load from `file://`).
