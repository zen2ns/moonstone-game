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
You start in the **Workshop** (the hub): a forge, the developer chest and a portal down into the dungeon. You start with only a basic sword; craft everything else at a forge or find it in treasure chests.

The Workshop and every dungeon **forge room** have a forge. Walk up to it and press **F**. The game pauses while the menu is open.

- **Craft**: forge new weapons, armor and runes (cost in red = not enough).
- **Upgrade**: pick an item, click one of your materials below it, press **Forge**, then choose 1 of 3 upgrades.
  - The material's **type** decides what kind of upgrade you get. A ★ next to a material means it has an upgrade made just for that item.
  - The material's **quality** decides how strong it is: white = Common, blue = Rare, purple = Epic (e.g. Iron → Steel → Moonsteel).
  - Each upgrade on an item costs more than the last.
  - Basic gear holds **3 upgrades** (the diamonds under the item). Elements use those slots too, so stacking elements costs you other upgrades.
- Element upgrades show on your weapon in game: flames, frost, sparks, moonlight, wind, poison drips, rocks. Stronger upgrades = bigger effects and a stronger glow. Armor element upgrades show as a faint hint on your head, body or feet.
- **Scrap**: break gear down for a small part of its recipe back.

Materials: **Wood, Stone, Metal, Leather, String**, plus an **essence** for each element. For now, the **developer chest** (in the Workshop) gives a pile of everything.

**Some upgrades you can roll** (each material has 3-5 for weapons, 3-4 for armor and runes):
- Weapons, normal: Serrated (bleed), Brutal / Precise (double-damage crits), Quickdraw (stronger right after a dash), Concussive (big hits stun), Impact Ring, Bloodthirst (kills heal), Hunter's Mark, Hook (big hits pull enemies in).
- Weapons, elements: Fireburst (kills explode), Scorched Earth (burning ground), Shatter, Deep Freeze, Icicles, Chain Lightning, Thunderclap (kills call lightning), Lunar Leech, Star Seekers (homing stars), Cyclone, Windwalker (hits speed you up), Plague, Corrode, Fissure, Stonehide (hits give guard).
- Armor: Barbed (thorns), Regrowth (heal over time), Stoneskin (guard that refills), Evasive (longer dash invulnerability), Lucky Charm (dodge), Fire / Frost / Venom Trail (dash leaves it behind), Static Dash, Lunar Step (kills reset your dash), Updraft, Rumble Step.
- **Runes** don't take normal upgrades. Each rune has **3 tiers** and goes up with its own element's essence: Tier II costs 3 Pure essence, Tier III costs 3 Radiant. Each tier renames the rune and makes it stronger (e.g. Firebolt -> Twin Fireball -> Meteor Volley, Thunderstorm -> Tempest -> Cataclysm).

**Gear-specific upgrades** (★): Sword Flurry / Whirlwind, Dagger Shadowstep / Fan of Knives, Shield Spiked / Steady Guard, Greatsword Executioner / Wide Arcs, Hammer Shockwave (stuns) / Aftershock, Bow Multishot / Longbow, Spear Long Shaft / Impale, Gauntlets Flurry / Earthbreaker, Glaive Ricochet / Razor Edge, Scythe Long Crescent / Soul Reap, Flail Spiked Ball / Long Chain, Boots Fleetfoot (dash farther) / Shoulder Charge, Helmet Clarity / Steadfast, Chest Second Wind / Thorns.

## The dungeon: Flooded Crypt
A run is **3 random floors**. Floors 1 and 2 end in a **miniboss** (the Drowned Warden and the Crypt Hound, in random order); floor 3 ends in the **final boss**, the Moon-Eater Golem. Beat it for a victory screen with your time, kills and gear found, two treasure chests and a portal home to the Workshop. Use the Workshop portal to start a run.

Press **F** to use things: chests, the moon spring, portals and forges.
- **Rooms are joined by short hallways.** When you walk into a combat room the doors slam shut (iron bars) until every enemy is dead. Most rooms are one wave, all at once. One or two rooms per floor are **ambush rooms** with 2-3 waves in a row (never the trap room). The top bar shows the wave and how many enemies are left. Clearing a room drops a few materials, and dropped items get pulled to you from a good distance.
- **8 to 12 rooms per floor:** the start room, combat rooms, **2 special rooms** (3 if you're lucky, see below) and the **miniboss room**.
- **Combat rooms** use random layouts: Colonnade (rows of pillars), Four Pillars, Graveyard (tombs), Flooded Hall, Storage (crate piles) and Scattered (fully random). No layout repeats on a floor. Sizes and details are random too.
- **Trap rooms** (at most one per floor): the **Spike Gauntlet** (rows of spikes that rise one after another like a wave, with a gap to slip through that switches sides) or the **Spike Shrine** (a ring of spikes around a statue that all snap up together). Other rooms have no traps.
- **Things in the way:** pillars and tombs block you and projectiles; **crates and urns** break (urns can drop healing orbs); **spike traps** cycle up and down (watch for the tips poking out) and hurt monsters too, so lure enemies onto them; puddles splash, moss and bones are just for mood.
- **Minimap** in the bottom right: the white room is where you are; each special room has its own colored icon, the boss is red.

### Gold
Monsters, crates, urns, chests and cleared rooms drop **gold coins** (shown next to your materials). Spend it at shops and gambling shrines. **If you die you lose all your gold**; it stays with you otherwise. Elite monsters drop extra.

### Special rooms
Each floor picks 2 (rarely 3) from this list. Use things in them with **F**.
- **Shop:** a merchant sells two pieces of gear or armor and a healing potion for gold.
- **Witch's hut:** the witch offers three runes. Take one for free; the other two vanish.
- **Treasure room:** a chest with new gear. **Forge room** and **Moon spring** (full heal once) are here too.
- **Gambling shrine:** feed the golden idol gold (10, then 15, 20, 25) and it spins: nothing, double gold, materials, essences, gear, or a free blessing.
- **Cursed vault:** a chained chest. Opening it locks the doors and calls glowing **elite** guardians. Beat them for gear, gold and essences.
- **Arena trial:** touch the obelisk and survive 30 seconds of monsters that never stop coming, then claim a reward chest.
- **Statue duel:** challenge the champion statue and it comes alive as an elite. Beat it for a reward chest.
- **Moon altar:** pick 1 of 3 **blessings** that last the whole run (more damage, speed, armor, lifesteal, regen, max HP, dodge, faster dash, faster runes, more gold).
- **Blood altar:** give up 15 max HP for a strong dark blessing (Wrath, Vampire, Blood Haste, Dark Arcana, Iron Blood).
- **Lost adventurer:** asks for 3 of a material. Help them and a gift chest waits for you at the start of the next floor.
- **Mimic:** looks exactly like a treasure room, until you open the chest and it bites back. Kill it for the real treasure.
- **Secret room:** hidden behind a **cracked wall** in some room's north wall. Hit the crack to break it open and find a chest and a pile of gold.

**Elites** are stronger, quicker versions of normal monsters with a gold glow and a little crown. Your blessings are listed under your gold in the top right.
- **Miniboss: The Drowned Warden.** A giant armored skeleton with a rusted greatsword. He cleaves up close (red arc warning; parry it to stagger him), leaps onto you (red circle), fires rings of bone shards, and raises skeletons at 2/3 and 1/3 health. Below half health he rages: faster, double cleaves, double rings. Beating a miniboss drops a treasure chest and opens a **portal to the next floor**, which is harder.
- **Miniboss: The Crypt Hound.** A huge skeletal dog with ghost-fire on its spine. It circles you fast, snaps when you're close (parry the bite), pounces (red circle), and from far away marks a red lane and charges. Dodge and it slams into the wall, **dazed**: your opening. It howls up bats at 2/3 and 1/3 health; below half it frenzies (red fire, double bites, double charges, bone shards on landing).
- **Final boss: The Moon-Eater Golem.** A stone giant with a moonstone core. It sweeps an **eye beam** across the room (pillars block it; or dash through), drops **rocks** (red circles), and pounds the ground to send out **quake rings** (dash through them). At 2/3 and 1/3 health it raises a **crystal shield**: break the pylons around the room to shatter it and stun the Golem. In its last phase the moonstone burns violet: the beam sweeps both ways, it throws rings of moon orbs, and everything is faster.
- **Crypt monsters:** **Skeleton** (raises its sword, then slashes), **Skeleton Archer** (aim line, then a fast bone arrow), **Slime** (hops at you, splits into two slimelets), **Bat** (flutters, then dives), **Ghost** (floats through pillars, fades out, reappears and casts slow homing wisps). Older monsters (Brute, Mite) show up from floor 2.

How it's built (`src/room.js`): rooms are placed on a 5x5 grid by growing a random tree from the start (plus a few loops), the boss takes the farthest dead end, and each room picks a template. Special rooms live in `src/specials.js` (templates, the things in them, and the pool with how often each shows up); blessings are in `src/blessings.js`. To add a room type or a new dungeon theme later, add a template to `TEMPLATES` or swap `THEME_CRYPT` and the enemy pool in `buildWaves`.

## Project layout
- `src/weapons.js`: every weapon's moves and numbers, plus equip rules. **Start here to tune combat.**
- `src/player.js`: movement, dash, and running weapon actions (swings, smashes, charges, arrows, block/parry).
- `src/enemies.js`: enemy AI (including the miniboss), crates/urns, projectiles, material drops.
- `src/crypt_sprites.js`: pixel art for the crypt monsters, props and the Warden.
- `src/world.js`: tile collision, sliding along walls, steering around pillars.
- `src/armor.js`: armor pieces, protection and speed.
- `src/skills.js`: rune skills, spell effects and enemy statuses (burn, chill, freeze).
- `src/forge.js`: forge menu, recipes, upgrade pools and rolling, scrapping.
- `src/upicons.js`: small pixel icons for every forge upgrade.
- `src/materials.js`: forging materials and the developer chest loot.
- `src/ui.js`: inventory screen and weapon HUD.
- `src/room.js`: the dungeon generator, room templates, crypt art, traps, waves, minimap, the secret wall.
- `src/specials.js`: the special rooms (shop, witch, gambling, cursed vault, trial, duel, altars, adventurer, mimic, secret room).
- `src/blessings.js`: run blessings from the moon and blood altars.
- `src/sprites.js`: all pixel art (text grids and generated weapons).
- `src/fx.js`, `src/sfx.js`: slashes, particles, damage numbers, banners, synthesized sounds.

No build step. To run it locally, serve the folder with any static web server (ES modules don't load from `file://`).
