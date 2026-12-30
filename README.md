# Moonstone — Combat Demo

A first playable slice of **Moonstone**, a forging-focused roguelike dungeon crawler. You play a **Moon Knight** whose cloak color you can change. (The Geodling rock creature is shelved for now; his art is still in `src/sprites.js`.)

## The story
The Sun god shattered the Moon, sure it was the source of all evil. But the Moon was the world's balance: its shards are its power with no mind left to guide it, warping everything they land near (that's what's in the dungeons), and with no Moon the days grow longer every year. The **Moon Knights** are people who did terrible things and were given a second chance: they gave up their own light to help the Moon (that's why their faces are dark), so they can only live inside the night. The **Moonstone**, the largest surviving shard, asks them to bring its pieces back and restore the balance, and warns them that its power will try to corrupt them.

**How it's told** (`src/story.js`): when the host presses START and somebody in the lobby hasn't seen it, everyone watches the opening (the Moon tells it over seven pictures, and you see her break open into the broken Moon of the title screen: `assets/story/moonbreak.png`), then your knights wake in the Workshop, and the Moon opens the portal with her own light and sends you down for the shard that already fell into the crypt. Tap Space or click for the next line, hold Space to skip all of it: that only skips it for you. Nobody can join until everyone is done watching.

**New players** get a few lessons on their own screen, one at a time: move, dash, forge a weapon, attack, special, portal. Nothing else can be used until each one is done. Joining in the middle of a run teaches moving, dashing and attacking first, and the rest back in the Workshop. What you've seen is remembered with your knight, for accounts and guests (accounts from before the story skip the lessons).

The first time you enter a dungeon, the Moon tells you about **Moon Surge** (X). The first time you get a **shard**, see a moon-touched monster's **remains**, or get a **rune**, the Moon explains it right then, even in the middle of a fight (a shard when you pick it up, remains as soon as they drop). A small prompt shows the key: devour, then for a rune, equip it and cast it. These never block anything.

While anyone is watching a scene or reading what the Moon says in the Workshop, the portal waits for them. In a dungeon nothing waits: her words are at the top of the screen, and you can fight while she talks.

## The Workshop
The knights' home is a clearing in a dark pine forest, under the Moonstone's **bubble of night**: mist between the trees, fireflies, and glowing Moonstone crystals (more of them at every stage). Every shard you ever bring back feeds the Moonstone (spending them on skills doesn't undo that). As it grows, a new trail opens through the trees to a new glade:

| Stage | Shards brought back | Opens |
|---|---|---|
| 0 | 0 | the forge, the Moonstone, the mirror shrine and the portal |
| 1 | 8 | the **training yard**: a ring of dummies, a dummy that rolls back and forth, an archery range, and a board showing the damage of your last flurry and per second |
| 2 | 20 | the **shard shop**: four pieces of Rare and Epic (sometimes Legendary) gear, new every day, paid in Moonstone shards |
| 3 | 40 | the **sparring ring**: knights inside it can hit each other (lightly; falling in the Workshop is harmless) |
| 4 | 65 | the **trophy hall**: a stone statue of every boss you've beaten |
| 5 | 95 | the **moon pool**: reset your skill tree and get all its shards back (press F twice) |

The Moonstone itself gets bigger at each stage. In co-op, the Workshop is always the **host's**, and every shard anyone in the party picks up feeds the host's Moonstone (guests' own Moonstones count their shards too). Dev mode opens everything.

**Play:** https://zen2ns.github.io/moonstone-game/

## Multiplayer (up to 4 knights)
The game opens on a **main menu**: your knight, in the gear you really wear, on a cliff under the broken moon. (Change your name at the Workshop's mirror shrine.)
- **Host:** opens the lobby screen (`src/lobby.js`) with a big **4-letter code** (click it to copy). Send it to your friends; press START whenever you like, alone or together. The code stays at the top of the Workshop, so people can still join later.
- **Join:** type a friend's code and press Join. You wait in the lobby until the host starts, or drop straight in if they already have.

There are **no servers to set up**. The players' browsers connect straight to each other (WebRTC, through the free [PeerJS](https://peerjs.com) service, which only helps them find each other). The host's browser runs the monsters and rooms, so the host should have the steadiest internet. If the host closes the game, the lobby ends. Hosting with nobody joining is just a solo game (and only solo games can pause).

On networks that block direct connections (like many school networks), the game automatically falls back to a **relay server** (a free Metered TURN server, 20 GB a month), which goes through the normal web port. Add `#relay` to the end of the address to force the relay, for testing.

- **Colors:** nine cloak colors (Frost, Ember, Verdant, Storm, Amethyst, Ruby, Onyx black, Rose pink, Pearl white). Everyone gets a random one that nobody else in the lobby has. Change it (and your name) at the **mirror shrine** in the Workshop; colors other knights wear are greyed out.
- **Fresh start every run:** everyone begins in the Workshop with bare fists and a few materials, enough to forge **one basic weapon of your choice** (sword, dagger, shield, spear, gauntlets, glaive or scythe). Nothing is saved between runs.
- **Portals:** stand next to the portal and press **F** to ready up (you stop moving while ready; F again cancels). When every knight is ready, the whole party goes through.
- **Rooms:** when one knight walks into a combat room the doors shut and everyone else is pulled in.
- **Falling:** a knight who runs out of health becomes a gravestone and comes back with half health when the room is cleared. If **every** knight falls, the run is over and the party goes back to the Workshop.
- **Loot:** everyone has their own gold, materials and gear. Drop gear or materials from the inventory (Q) to give them to a friend: dropped things stay where they land until someone walks over them. Drops go to whoever grabs them, chests to whoever opens them first, and the shop's wares to whoever buys first. The witch offers **4 runes** (5 with Coven Friend) and the moon altar **3 pacts** (4 with Altar Seeker): each knight takes one, first come, first served. Moonstone Shards are a currency, not a material: you can't drop or trade them. Corruption is your own: nobody can take yours or give you theirs, but everyone fights your shadow.
- **Scaling:** with more knights, monsters get more health (+50% per extra knight), hit a bit harder (+10%) and come in bigger waves (+45%).
- **Health bars** for the whole party run along the bottom of the screen: each knight's portrait, name, health and two equipped runes (with cooldowns).

## Dev mode
**DEV MODE** in the settings turns on infinite materials (999 of everything, always topped up). It stays on until you turn it off. Your real materials are set aside while it's on, and those are what your account saves, so turning it off gives you back exactly what you had. Anything you forge or upgrade in dev mode you keep.

## Accounts
On the title screen, make an account (username + password) or log in. While you're logged in, your gear, materials, color and knight name are saved every few seconds and stay with you between runs (only gold, pacts and corruption reset). When you join someone's game you bring all of it with you. **Guests** pick a name before their first game and keep their stuff too, saved in this browser only. Making an account moves all of it into the account. Logging in to an account that already exists deletes the guest's knight (the game warns you first).

**Accounts are saved online** (Firebase), so you can log in from any computer or browser. Passwords need at least 6 characters. A ☁ next to your name means you're saved online.
- **You stay logged in**: open the game again and you're already in. Press **LOG OUT** to stop that (do it on shared computers).
- Your save goes online every 20 seconds while something changed, and when you close the tab. A copy is also kept in your browser, so if a network blocks the save server (some school wifi does), you can still log in and play from that copy; it goes online the next time you have a connection.
- Accounts made before saves went online move online by themselves the first time you log in (if the password is at least 6 characters).

## Controls
| Input | Action |
|---|---|
| WASD | Move |
| Left click | **Tap**: your weapon's attack. **Hold**: its charged special (shield: block) |
| Right click / E | Cast your rune skills |
| Space | Dash (you can't be hit while dashing) |
| X | **Moon Surge** (costs corruption, see below) |
| I / Tab | Inventory: an **Equipment** tab (click gear to equip it) and a **Materials** tab. **Q** drops what the mouse is over (**Shift+Q**: a whole stack of materials) |
| F | Use things: forges, chests, shops, altars... Ready up at portals |
| Esc | Pause (solo only) · M: mute · N: music on/off |

## Sound and music
Sound effects are synthesized in the browser, layered like real foley instead of chiptune beeps: whooshing swings, meaty impacts, ringing metal on blocks and parries, bones that rattle apart, slimes that squelch, spirits that wail, heavy monsters that crash down, crackling fire, glassy ice, sparking lightning, coins, footsteps, creaking chests and grinding doors, all in a shared crypt reverb. Menu clicks stay simple.

Seven recorded orchestral tracks (`assets/music`, made with PixelLab), each in two versions: the title, the Workshop, the Crypt, the Hollows, the Gloamwood, a loose shadow, and bosses. One version is picked at random; when it ends the other plays. Moving to a new area or into danger crossfades. **M** mutes everything, **N** turns just the music on or off (both are remembered).

## Corruption and the Moonstone
The **Moonstone** sits in the middle of the Workshop. Press **F** at it to open its **skill web**: 121 skills you buy with Moonstone Shards, all growing out of the **Moonstone Heart** in the middle (1 shard). You can buy a skill once the one it grows from is yours. The web is bigger than its window: drag it around (or use the mouse wheel; shift + wheel scrolls up and down). Hover a skill to read it, click it to buy it. What you unlock stays forever. Skills cost 2 to 8 shards, more the deeper they are: a full web is a late-game goal.

**PICK ONE forks.** Many skills sit on forks marked PICK ONE. Buying anything on one path seals the fork's other paths forever (they gray out). The first skill you buy on a fork asks you to click twice. Some paths lead to another fork. (Old saves: skills that no longer exist, and the cheaper side of any fork you'd bought both sides of, are refunded as shards.)
- **Combat** (up): Moon Fury (+8% damage) → Weapon Training (every weapon 6% faster), which splits into four weapon families. Each has 2 skills, then a fork of two styles (2 skills each):
  - **Blades** (+12% damage, 12% faster swings) → **Duelist** (10% crits, +30% to weakened monsters) or **Blade Dancer** (15% faster combos, 25% wider swings).
  - **Heavy** (+12% damage, more knockback and stun) → **Crusher** (+20% big hits, every hit stuns longer) or **Colossus** (charge attacks charge 20% faster and hit 30% harder).
  - **Reach** (+12% damage, more reach and arrow speed) → **Sharpshooter** (pierce / bounce once more, 12% crits) or **Skirmisher** (+40% right after a dash, big hits pull monsters in).
  - **Shield** (bashes +25%, 60% longer parry window) → **Bastion** (+10 guard, monsters that hit you take 20% back) or **Charger** (longer bash rushes, bashes +40%).
  - **Killer's Path**: Killer Instinct (5% crits) → Executioner (+20% to weakened monsters) → pick one of three: **Assassin** (+35% right after a dash, longer dash invulnerability), **Reaper** (kills heal 2, another +15% to weakened monsters) or **Berserker** (+15% damage under half health, 2% lifesteal).
  - **Runes**: Attunement (+10%) → Rune Haste (12% faster) → **Elemental Mastery** (+5%), the hub of the **seven elements**. Element skills never *give* you an element: they make what it already does stronger, so they only matter once a weapon, rune or accessory of yours uses it. They key off the effect (anything burning, chilled, poisoned, zapped, hit by moon or earth, or knocked back), never one particular rune, and they work for the whole party. Each element: a root skill, then a fork of two paths (2 skills each), plus its **Heart** (take 20% less of that element's damage, its runes and effects 15% stronger):
    - **Fire**: Kindling (burns hurt 50% more) → **Inferno** (burning monsters set their neighbours alight; burning monsters explode when they die) or **Searing** (burns last 60% longer; burning monsters take +20%).
    - **Ice**: Brittle (chilled monsters take +20%) → **Glacier** (hits on chilled monsters can freeze them solid; chill lasts longer and slows more) or **Icicle** (big hits on chilled monsters fire 2 ice shards; every ice shard volley gets one more shard and shards hit 60% harder).
    - **Lightning**: Arc (lightning jumps to 1 more monster) → **Storm Caller** (lightning kills call down a thunderbolt; thunderbolts 50% bigger and stronger) or **Conductor** (lightning +20% and stuns longer; lightning hits make monsters take +15% for 3s).
    - **Moon**: Full Bloom (moon bursts and blasts 40% bigger) → **Lunar Healer** (moon damage heals you 8% of it; moon kills heal 3) or **Starcaller** (moon hits make monsters take +15% for 3s; every moon burst lets loose a homing star).
    - **Wind** (knockback, so it helps every weapon): Gale Force (all knockback +25%) → **Rampart** (monsters knocked hard into walls take damage; slams deal double and stun longer) or **Bowler** (monsters you send flying knock down the ones they hit; bowled monsters take double and stay down longer).
    - **Poison**: Virulence (poisoned monsters take +20%) → **Plague** (poisoned monsters burst into a toxic cloud when they die; clouds 50% bigger and longer) or **Venom** (poison lasts longer and ticks faster; every hit on a poisoned monster makes its poison hurt more, up to +3 a tick).
    - **Earth**: Cracked Armor (earth hits make monsters take +20% for 3s) → **Tremor** (quakes and earth blasts 30% bigger and stun longer; quakes rumble again a moment later) or **Fortress** (earth hits give you guard; +12% damage while you have guard).
- **General** (right): Vigor (+15 HP) and Deep Pockets (+25% gold), then your **Body**, pick one:
  - **Swift**: +8% speed → dash 20% faster → 6% dodge → pick one: **Phantom** (longer dash invulnerability, kills can reset your dash) or **Windrunner** (another +10% speed, +30% weapon damage right after a dash).
  - **Ironhide**: +6 armor → +25 HP → 0.5 HP/s regen → pick one: **Titan** (+40 HP, +15 guard) or **Ironclad** (+8 armor, monsters that hit you take 25% back).
- **Special Rooms** (down): Treasure Sense (chests give 50% more gold and materials) → Silver Tongue (shop 20% cheaper) → **Fortune**, pick one: **High Roller** (the gambling idol almost never comes up empty, and lets you spin 2 more times) or **Haggler** (shop another 15% cheaper, +15% gold). Also: Clear Spring (springs cleanse twice as much) → Altar Seeker (altars offer a 4th pact); Secret Sight (cracked walls glow) → Hoarder (chests more likely to hold a shard); Coven Friend (the witch offers a 5th rune) → Champion's Spoils (trials and statue duels give a second chest).
- **Light or Dark** (left): the biggest fork. You can only ever have one.
  - **Light** resists the stone: Steady Mind (20% less corruption) → Deep Vessel (30% bigger bar) → pick one: **Guardian** (Last Light: once a run a killing blow leaves you at 1 HP; Pure Heart: another 20% less corruption) or **Radiant** (+15% damage while your bar is under half; +30% damage to shadows).
  - **Dark** feeds on it: Hunger (devouring heals twice as much) → Blood Moon (3% lifesteal) → pick one: **Glutton** (twice as many moon-touched monsters; Eclipse: the fuller your bar, the harder you hit, up to +25%) or **Moon-Eater** (Moon Surge lasts 50% longer, its blast is twice as big, and it recharges 35% faster).

Every knight has a **corruption bar** (bottom left, the same size for everyone: 100; your health is the big red bar right under it). Everyone's corruption also shows as a small violet bar above their health in the party panel at the bottom. Being greedy with moon power fills it:
- **Picking up a Moonstone Shard: +8.** Shards don't fly to you like other drops, so taking one is a choice.
- **Moon Surge (X): +20.** A violet blast around you, then 7 seconds of +40% damage and +20% speed. 14 second cooldown.
- **Devouring: +12.** About 1 in 8 monsters is **moon-touched** (violet outline). When one dies it leaves glowing remains: press **F** to devour them and heal 30% of your max HP.
- **Moon altar pacts: +30.** Each knight picks 1 of 3 pacts that last the run (Moon Fury +30% damage, Lunar Haste, Night Shell +15 armor, Blood Moon 7% lifesteal, Dark Arcana, Night Vigor +40 HP, Shadow Veil 15% dodge, Moonwell, Gilded Moon +80% gold).
- **Moon springs** heal you fully and cleanse 40% of your bar (once per knight).

When your bar passes 75% the moon beside it turns into a picture of **what's coming**, so you can run for a moon spring or go for it. When it fills, that happens (picked at random, never the same twice in a row). Afterwards the bar is empty again:
- **Shadow**: your shadow tears free and the room locks until it's beaten. It has your gear and weapon and about twice your health (2x alone, 2.3x with friends), and hits a little softer than you. Until it's beaten, shards stay on the floor and nothing can be devoured.
- **Moontide**: every monster in the next room is soaked in moon power: +30% health, +20% damage, 15% faster. They can all be devoured.
- **Greed** (co-op only): for 4 seconds you drink 28% of each friend's health (never their last 1) and heal half of it.
- **Black Moon**: 16 seconds of fighting with Moon Surge's bonuses and more (+60% damage, +32% speed in all) and violet bursts on every weapon hit, but it eats 1.8% of your health a second (never the last 1).
- **Moonfall**: 15 seconds of moon rocks crashing down around you. Circles show where. They hurt monsters and knights.
- **New Moon**: you only see what's near you until the room is won (30 seconds of fighting at most). Monsters lose track of you, and hits they don't see coming do double damage.
- **Gravity**: for 15 seconds monsters, shots and loot are dragged toward you.

No Moon Surge and no pacts while one of these is going on. Time only counts down in fights. Violet cracks and motes spread over your knight from 75%, at their strongest from 95%.

Gear forge upgrades are switched off for now (`GEAR_UPGRADES` in `src/forge.js`, all the code is still there); runes still level up at the forge.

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

## Rarity
Gear and materials come in four rarities, shown by the color of their border and name:
**Common** (gray), **Rare** (blue), **Epic** (purple) and **Legendary** (orange).
Rarer gear hits harder, holds more upgrades (3 / 4 / 5 / 6 slots), and has its own built-in effects (shown in its tooltip).
Chests, shops and bosses can drop rarer gear and materials; bosses and deeper floors drop better loot.

**Godlike** (whitish purple, with a glowing border) is a fifth rarity, for gear only. There are no Godlike materials,
and Godlike gear never drops: you forge it from a big pile of Legendary materials, boss trophies and Moonstone Shards. It holds 7 upgrades.

| Godlike | Type | What it does | Recipe |
|---|---|---|---|
| Crimson Godslayer | Greatsword | Every combo swing throws a crimson wave (the last one a huge one), the charged GODSLAYER spin throws a giant wave plus a ring of crimson waves in every direction. Heals on hit and on kill, +50% damage to weakened monsters, 12% crits | 6 Sunsteel, 4 Legendary Leather, 4 Legendary Ember and 3 Legendary Moon essence, a Drowned Crown, a Hellhound Fang, 2 Golem Hearts, 6 Moonstone Shards |
| Heavenpiercer | Bow | Every arrow pierces: two that go through 3 monsters, then a fan of five that goes through everything. The charged HEAVEN'S VERDICT shot goes through everything and brands runes of light along its path; they explode one after another, then a judgment burst where it ends throws a ring of exploding light arrows (up to ten at full charge). 20% crits, +40% damage to weakened monsters, heals on hit | 6 Legendary Wood, 4 Legendary String, 3 Legendary Storm and 4 Legendary Moon essence, a Drowned Crown, a Hellhound Fang, 2 Golem Hearts, 6 Moonstone Shards |

Picture weapons (like the Godslayer) are pixel art in `assets/`, used exactly as drawn: never shrunk or smoothed, and only ever
turned by whole quarter turns, so no pixel gets smeared (`src/custom_art.js`).

### Weapon variants
Every weapon above is Common. Each one has stronger versions, and you can **forge** any of them straight away,
even a Legendary with no Epic in your bag. Stronger versions cost more, and better materials.

| Family | Rare | Epic | Legendary |
|---|---|---|---|
| Sword | Twin Blades (dual-wield, 4-hit combo) · Jade Scimitar (poison; big swing throws a venom wave) | Frostbrand · Ember Saber (big swing throws a fire wave) | Moonblade (moon waves) · **Ember & Rime** (dual: fire saber in the right hand, ice saber in the left) |
| Daggers | Fang Knives | Venom Kris | Shadow Fangs |
| Shield | Tower Shield | Storm Aegis | Sun Aegis |
| Greatsword | Claymore | Obsidian Cleaver | Dragonfang (fire waves) |
| Hammer | Iron Maul | Geode Crusher | Thunder Hammer |
| Bow | Longbow | Frost Bow · **Arbalest** (crossbow: heavy piercing bolts) | Moonbow · Storm Repeater (rapid-fire crossbow) |
| Spear | War Pike | Trident (wide thrusts, icicles) · Halberd (3rd hit spins and pulls) | Dragon Lance |
| Gauntlets | Iron Knuckles | Magma Fists | Storm Fists |
| Glaive | Chakram | Gale Disc | Eclipse Disc |
| Scythe | Bone Reaper | Shadow Scythe · Venom Sickles (dual) | Soul Harvester |
| Flail | Morning Star | Venom Flail | Comet Flail |

**Ember & Rime** (Legendary sword): the Twin Blades' 4-hit combo with a fire saber in the right hand and an ice saber in the left. Right-hand slashes burn and leave fire on the ground, left-hand slashes chill and throw icicles, and the cross-slash throws a fire wave and an ice wave in an X. Hitting a monster that is burning AND chilled bursts it in **steam** for extra damage. Reforge it from the Ember Saber or the Frostbrand with 2 Legendary ember essence, 2 Radiant frost essence and a boss trophy.

**Every bow shoots its own arrows** (`src/arrows.js`, bursts in `src/signature.js`): the Bow a plain wooden arrow; the
Longbow a long arrow that hits up to 50% harder the farther it flies; the Frost Bow ice-crystal arrows that shatter into
a chilling frost burst; the Arbalest thick iron bolts that stagger; the Moonbow crescent arrows trailing stars, with a moon
pulse on every hit; the Storm Repeater crackling lightning bolts that arc to a second monster; the Heavenpiercer arrows of
light that explode into light (rays and a flash that hurt everything nearby; up to 4 bursts per arrow, and one where it ends).

**How better weapons feel different** (`src/signature.js`). Every Rare+ weapon leaves its own slash trail, and its hits burst
in the same colors. The trail matches the weapon's element: flames, ice shards, crawling lightning, dripping venom, twinkling
moon stars, wind lines, rock chips or blood. Shadow Fangs and the Shadow Scythe rip **void tears** in the air that snap shut.
Spears and gauntlets leave a streak along each jab. The rarer the weapon, the more there is.

Legendary weapons also get their own **charge attack**:

| Weapon | Charge attack |
|---|---|
| Moonblade | Lunar Fan: a spin that throws a fan of moon crescents (5 at full charge) |
| Ember & Rime | Frostfire: a spin with both blades that throws a ring of alternating fire and ice waves (8 at full charge) |
| Shadow Fangs | Void Step: a longer shadow dash that leaves tears in space; they snap shut and hurt anything inside |
| Dragonfang | Dragon's Wrath: an overhead cleave, then fire pillars march out ahead of you |
| Thunder Hammer | Thundercall: the slam calls lightning down on up to 6 nearby enemies |
| Storm Fists | Thunder Punch: the shockwave punch also calls lightning on the nearest enemies |
| Dragon Lance | Blazing Charge: the lunge leaves fire pillars all along your path |
| Moonbow | Starfall: stars fall from the sky along the arrow's path |
| Storm Repeater | Storm Volley: four more bolts follow the thunder bolt |
| Eclipse Disc | Eclipse: a black hole opens where you aim, drags enemies in, then collapses |
| Soul Harvester | Soul Storm: a full spin that throws wind crescents in every direction |
| Sun Aegis / Storm Aegis | A perfect parry bursts into sunfire / calls lightning |
| Comet Flail / Venom Flail | Let go after a long whirl to hurl a burning comet / a splash of poison |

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

Armor sets (wear all 3 pieces for the set bonus; each piece also has its own effect):

| Set | Rarity | Pieces | Full-set bonus |
|---|---|---|---|
| Arcane | Rare | Mystic Hood / Robe / Slippers | Faster runes (no set bonus) |
| Ranger | Rare | Ranger Hood / Jerkin / Boots | +8% speed, dash cooldown -15% |
| Gladiator | Rare | Gladiator Helm / Harness / Greaves | +20 max HP, attackers take 30% back |
| Wolfpelt | Rare | Wolfpelt Hood / Coat / Boots | +10 max HP, you slowly heal, dashing through enemies bites them |
| Bone Warden | Rare | Bone Warden Skull / Ribcage / Greaves | a 20 guard that refills, attackers take 20% back |
| Ronin | Rare | Ronin Kabuto / Armor / Tabi | kills often reset your dash, dashing through enemies cuts them, +5% speed |
| Lunar | Epic | Moonsilver Helm / Plate / Greaves | (no set bonus) |
| Shadow | Epic | Shadow Cowl / Garb / Treads | +10% dodge, kills often reset your dash |
| Plague Doctor | Epic | Plague Doctor Mask / Coat / Boots | Venom effects +30%, rune cooldowns -10%, poison barely hurts you |
| Deep Diver | Epic | Deep Diver Helmet / Suit / Boots | a 25 guard that refills, +15 max HP, deep water doesn't slow you |
| Frost Knight | Legendary | Frost Crown / Plate / Greaves | Frost effects +30%, refilling guard, frost burst when hit |
| Fire King | Legendary | Flame Crown / Mail / Sabatons | Fire effects +35%, more healing, once per room survive a fatal hit |
| Storm Lord | Legendary | Storm Helm / Mail / Boots | Storm effects +30%, rune cooldowns -10%, dash zaps |
| Void Sovereign | Legendary | Void Sovereign Crown / Mail / Greaves | Moon effects +30%, +8% dodge, kills often reset your dash; the greaves leave pools of starlight |

**Grand helmets** (`src/helms.js`) are the showpiece of the better sets, drawn pixel by pixel for the side, front and back
views, with little animations: the Frost Knight's crown of ice shards twinkles and sheds snow, the Fire King's molten
helm has ram horns and a crown whose points burn, the Storm Lord wears golden lightning wings that crackle, the Void
Sovereign has black spires under a broken halo with a light circling it. The Wolfpelt Hood is a wolf's head (ears,
snout, fangs) and the Plague Doctor wears a wide hat, a beaked mask and glowing green goggles that puff herb smoke. The Bone Warden is a horned beast skull with ghost-fire burning in its eye sockets, the
Ronin wears a red kabuto with a gold crescent crest and an iron face mask, and the Deep Diver is a brass diving helmet
with a glowing porthole and bubbles rising from its valve.

### Drawing order
Effects are layered by depth like everything else: the part of a slash above your knight's middle is drawn behind them
(and behind the weapon), the near part in front of the body but under the weapon. Sparks, embers and dust are sorted with
the knights and monsters; shockwave rings lie on the floor; area spells are split so the far half is behind whoever
stands in them. Only hit flashes, bolts from the sky and damage numbers always draw on top.

## Accessories
Four accessory slots under your knight in the inventory: **Back**, **Necklace**, **Ring** and **Charm** (one of each).
Find them in chests and shops, or forge them on the forge's **Trinkets** tab. They take forge upgrades like armor.
The **Back** slot holds capes, wings, backpacks, quivers, shells and banners; capes sway as you run, wings flap,
banners wave over your head, and charms dangle from your belt. Necklaces and rings are too small to see.
Rarer ones give an ability (★ in the tooltip):

| Accessory | Slot | Ability |
|---|---|---|
| Bramble Cape | Cape | Thorns scratch monsters right next to you |
| Cloak of Shadows | Cape | Dashing leaves a shadow that bursts after a moment |
| Mantle of Embers | Cape | You leave burning footprints |
| Winter's Shroud | Cape | Monsters near you are always chilled |
| Adventurer's Pack | Back | (Common) +HP and armor, with a bedroll on top |
| Hunter's Quiver | Back | (Common) faster arrows, a little crit |
| Turtle Shell | Back | (Rare) lots of armor and guard, a bit slower |
| War Banner | Back | (Rare) +damage and slow healing; the flag waves over your head |
| Wings of the Gale | Back | Dashing beats your wings and blows nearby monsters away |
| Alchemist's Satchel | Back | Every 5 s you lob a fire, frost or poison potion at the closest monster |
| Wings of the Wyrm | Back | Dragon wings: where your dash lands, the ground erupts in fire |
| Seraph Wings | Back | Dashing throws a fan of five glowing feathers |
| Pendant of Orbiting Stars | Necklace | Two small moons circle you and hit monsters |
| Heart of the Mountain | Necklace | Stoneskin: after 4 s without being hit, the next hit is blocked |
| Eye of the Storm | Necklace | Lightning strikes a nearby monster every few seconds |
| Serpent Choker | Necklace | Getting hit bursts a poison cloud around you |
| Zephyr Amulet | Necklace | After every dash: +30% move and attack speed for 2 s |
| Berserker Band | Ring | Under 40% health: +35% damage and faster movement |
| Moonstone Ring | Ring | 20% chance runes cast twice, rune cooldowns -15% |
| Ring of the Old King | Ring | Every kill gives you guard |
| Granite Band | Ring | The end of every dash stamps a small quake that stuns |
| Ring of the Four Winds | Ring | Every 6 s a whirlwind bursts out of you when monsters are close |
| Wisp in a Jar | Charm | A little wisp follows you and shoots homing bolts |
| Cursed Doll | Charm | Whatever hits you is hexed: it takes +50% damage for 4 s |
| Bottled Lightning | Charm | Every 5th hit calls lightning down on that monster |
| Idol of the Mountain King | Charm | Your hits sometimes shake the ground, hurting and stunning everything near the monster |
| Phoenix Feather | Charm | Once per floor, when you fall you rise again in a burst of fire |
| Stasis Glass | Charm | Once per room, dropping below 30% health freezes every monster for 3 s |

There are 41 in all. The plainer ones give stats: health, protection, speed, crit, dodge, element power, gold and more.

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
| Flame Wall | Ember | 8s | Wall of fire at the cursor |
| Blizzard | Frost | 12s | Snowstorm at the cursor: chills, hurts, pelts with ice |
| Thunder Step | Storm | 5s | Lightning dash to the cursor, shocking what you pass |
| Tornado | Gale | 9s | Slow tornado that drags enemies in and eats shots |
| Wind Blades | Gale | 4s | Fan of piercing wind blades |
| Toxic Darts | Venom | 3s | Volley of poison darts |
| Plague Burst | Venom | 8s | Poisoned enemies nearby burst and spread poison |
| Boulder | Stone | 7s | Rolling boulder that crushes and shatters on walls |
| Granite Shell | Stone | 14s | Guard, a stun slam, and rocks circling you |

## Forging
You start in the **Workshop** (the hub): a forge, the mirror shrine (your color and name) and a portal down into the dungeon. You start with bare fists and enough materials for one basic weapon (a weapon you forge with empty hands is equipped right away); find everything else in the crypt.

The Workshop and every dungeon **forge room** have a forge. Walk up to it and press **F**. The game pauses while the menu is open.

- **Craft**: forge new weapons, armor and runes (cost in red = not enough).
- **Runes**: level up your runes (see below). *Weapon and armor upgrades are shelved for now: the rest of this list describes them for when they come back (`GEAR_UPGRADES` in `src/forge.js`).*
- **Upgrade** (shelved): pick an item, click one of your materials below it, press **Forge**, then choose 1 of 3 upgrades.
  - The material's **type** decides what kind of upgrade you get. A ★ next to a material means it has an upgrade made just for that item.
  - The material's **quality** decides how strong it is: gray = Common, blue = Rare, purple = Epic, orange = Legendary (e.g. Iron → Steel → Moonsteel → Sunsteel).
  - **Every upgrade costs one Moonstone Shard** plus the material (a little more material for each upgrade already on the item). Shards are rare, so pick which gear is worth it.
  - Basic gear holds **3 upgrades** (the diamonds under the item). Elements use those slots too, so stacking elements costs you other upgrades.
- Element upgrades show on your weapon in game: flames, frost, sparks, moonlight, wind, poison drips, rocks. Stronger upgrades = bigger effects and a stronger glow. Armor element upgrades show as a faint hint on your head, body or feet.
- **Fuse**: turn lower materials into better ones (FUSE does one, FUSE ALL does as many as you can afford). Common → Rare: 10 of it. Rare → Epic: 12 of it + 3 of its monster part. Epic → Legendary: 15 of it + 3 Moonstone Shards. Any 20 monster parts also fuse into 1 Moonstone Shard.
- **Scrap**: break gear down for a small part of its recipe back, and half the Moonstone Shards you spent upgrading it.

**Materials** (three layers, rarer the higher you go):
- **Basic materials**: Wood, Stone, Metal, Leather, String, plus an **essence** for each element. Each comes in 4 qualities. Common drops everywhere, Rare sometimes, Epic rarely; **Legendary materials only come from the final bosses of the Hollows and the Gloamwood, or from fusing**.
- **Monster parts**: each kind of monster drops its own. Bone (skeletons, archers), Bat Wing, Slime Gel, Ectoplasm (ghosts), Mite Shell, Venom Gland (spitters), Brute Horn. Elite monsters always drop one.
- **Boss trophies**: Drowned Crown (Warden), Hellhound Fang (Hound), Golem Heart (Golem). Every Legendary piece needs one.
- **Moonstone Shards**: a currency for the Moonstone's skill web, rune tiers and fusing (they show next to your gold, not in your bag). In co-op every knight gets every material and shard found, but only the one who picks a shard up is corrupted. From bosses, elites (sometimes), treasure chests (often), and sometimes from clearing a room.

**Recipes**: basic gear takes just two materials. Better gear takes 2 + 2 materials of its rarity plus monster parts (Rare: 1, Epic: 2) or a boss trophy (Legendary). Which part depends on the gear's theme: frost gear wants Ectoplasm, venom gear Slime Gel, storm gear Bat Wings and so on. The tooltip on every material says where it comes from. For now, the **developer chest** (in the Workshop) gives a pile of everything.

**Some upgrades you can roll** (each material has 3-5 for weapons, 3-4 for armor and runes):
- Weapons, normal: Serrated (bleed), Brutal / Precise (double-damage crits), Quickdraw (stronger right after a dash), Concussive (big hits stun), Impact Ring, Bloodthirst (kills heal), Hunter's Mark, Hook (big hits pull enemies in).
- Weapons, elements: Fireburst (kills explode), Scorched Earth (burning ground), Shatter, Deep Freeze, Icicles, Chain Lightning, Thunderclap (kills call lightning), Lunar Leech, Star Seekers (homing stars), Cyclone, Windwalker (hits speed you up), Plague, Corrode, Fissure, Stonehide (hits give guard).
- Armor: Barbed (thorns), Regrowth (stronger healing), Stoneskin (guard that refills), Evasive (longer dash invulnerability), Lucky Charm (dodge), Fire / Frost / Venom Trail (dash leaves it behind), Static Dash, Lunar Step (kills reset your dash), Updraft, Rumble Step.
- **Runes** don't take normal upgrades. Each rune has **3 tiers** and goes up with its own element's essence: Tier II costs 3 Pure essence, Tier III costs 3 Radiant (plus a Moonstone Shard each). Each tier renames the rune and makes it stronger (e.g. Firebolt -> Twin Fireball -> Meteor Volley, Thunderstorm -> Tempest -> Cataclysm).

**Gear-specific upgrades** (★): Sword Flurry / Whirlwind, Dagger Shadowstep / Fan of Knives, Shield Spiked / Steady Guard, Greatsword Executioner / Wide Arcs, Hammer Shockwave (stuns) / Aftershock, Bow Multishot / Longbow, Spear Long Shaft / Impale, Gauntlets Flurry / Earthbreaker, Glaive Ricochet / Razor Edge, Scythe Long Crescent / Soul Reap, Flail Spiked Ball / Long Chain, Boots Fleetfoot (dash farther) / Shoulder Charge, Helmet Clarity / Steadfast, Chest Second Wind / Thorns.

## The dungeons
The Workshop portal opens a menu of dungeons (a picture, the name and a difficulty rank for each): pick one and everyone goes through together (any knight can pick). A green check mark shows who is ready. There are three so far:
- **The Flooded Crypt** (rank D: Common to Rare gear): the first dungeon, below.
- **The Geode Hollows** (rank C: Rare to Epic gear): a deep crystal cave, harder from the first floor (see its section). For now it's open from the start for testing; later it will unlock after you beat the Crypt.

## The Flooded Crypt
A run is **9 random floors**, each a little harder than the last. Floors 3 and 6 end in a **miniboss** (the Drowned Warden and the Crypt Hound, in random order); floor 9 ends in the **final boss**, the Moon-Eater Golem. Every other floor has a **portal room** instead, with the portal already open: rush straight to it, or explore the whole floor first and come back. Beat it for a victory screen with your time, kills and gear found, two treasure chests and a portal home to the Workshop. Ready up at the Workshop portal to start a run.

Press **F** to use things: chests, the moon spring, portals and forges.
- **Rooms are joined by short hallways.** When you walk into a combat room the doors slam shut (iron bars) until every enemy is dead. Every room is one fight, all the monsters at once. The top bar shows the wave and how many enemies are left. Clearing a room drops a few materials, and dropped items get pulled to you from a good distance.
- **7 to 11 rooms per floor:** the start room, combat rooms, **2 special rooms** (3 if you're lucky, see below) and either the **boss room** (every third floor) or the **portal room**.
- **Combat rooms** use random layouts: Colonnade (rows of pillars), Four Pillars, Graveyard (tombs), Flooded Hall, Storage (crate piles) and Scattered (fully random). No layout repeats on a floor. Sizes and details are random too.
- **Hazard rooms** (about half the combat rooms, at least one per floor, no repeats until you've seen them all). Every hazard hurts monsters too, so use it on them:
  - **Spike Gauntlet**: rows of spikes rise one after another like a wave, with a gap that switches sides. **Spike Shrine**: a ring of spikes around a statue.
  - **Fire Hall**: columns of flame vents. The grates glow orange, then shoot fire, sweeping across the room.
  - **Dart Hall**: skull statues on the side walls. Their eyes flash and a red line shows the dart's path, then they fire across the room. Hide behind the pillars, or line monsters up.
  - **Powder Store**: **powder kegs** among the crates. Break one and it explodes, badly hurting monsters nearby and setting off other kegs. You get hurt too if you're close. (Plain rooms sometimes have a keg or two.)
  - **Sunken Hall**: pools of deep water slow everyone who walks through (dashing still works; flying monsters don't care).
  - **Cave-In**: while you fight, rocks keep falling. A red circle grows where each one will land.
- **Things in the way:** pillars and tombs block you and projectiles; **crates and urns** break (urns can drop healing orbs), **powder kegs** explode; **spike traps** cycle up and down (watch for the tips poking out) and hurt monsters too, so lure enemies onto them; puddles splash, moss and bones are just for mood.
- **Minimap** in the bottom right: the white room is where you are; each special room has its own colored icon, the boss is red, the portal room purple.

### Gold
Drops (gold and materials) hop over pillars and tombs instead of getting stuck on them, and anything you leave behind when you walk out of a room flies straight to you. Moonstone Shards are the exception: they wait on the floor.

Monsters, crates, urns, chests and cleared rooms drop **gold coins** (shown next to your materials). Each knight has their own gold. Spend it at shops and gambling shrines. Every run starts with none. Elite monsters drop extra.

### Special rooms
Each floor picks 2 (rarely 3) from this list. Use things in them with **F**.
- **Shop:** a merchant sells two pieces of gear or armor and a healing potion for gold.
- **Witch's hut:** the witch offers four runes. Each knight takes one for free; the rest vanish once everyone has chosen.
- **Treasure room:** a chest with new gear. **Forge room** and **Moon spring** (full heal and cleanses 40% of your corruption, once per knight) are here too.
- **Gambling shrine:** feed the golden idol gold (10, then 15, 20, 25) and it spins: nothing, double gold, materials, essences, gear, or a Moonstone Shard.
- **Cursed vault:** a chained chest. Opening it locks the doors and calls glowing **elite** guardians. Beat them for gear, gold and essences.
- **Arena trial:** touch the obelisk and survive 30 seconds of monsters that never stop coming, then claim a reward chest.
- **Statue duel:** challenge the champion statue and it comes alive as an elite. Beat it for a reward chest.
- **Moon altar:** each knight picks 1 of 3 **pacts** that last the whole run, and each costs 30 corruption (see Corruption above).
- **Lost adventurer:** asks for 3 of a material. Help them and a gift chest waits for you at the start of the next floor.
- **Mimic:** looks exactly like a treasure room, until you open the chest and it bites back. Kill it for the real treasure.
- **Secret room:** hidden behind a **cracked wall** in some room's north wall. Hit the crack to break it open and find a chest and a pile of gold.

**Elites** are stronger, quicker versions of normal monsters with a gold glow and a little crown. Your pacts are listed under your gold in the top right.
- **Monsters hit hard, but every attack is telegraphed**: the ground shows where the hit will land (a lane for lunges, a wedge for slashes, a circle for dives, lines for shots). It turns red right before the hit. Watch for it and dash.
- **Miniboss: The Drowned Warden.** A giant armored skeleton with a rusted greatsword who rises out of the water. He cleaves up close (red arc warning; parry it to stagger him), leaps onto you (red circle), lunges forward in a long sword thrust (red lane), spins his sword around himself, drives it into the floor to send out a **tidal wave** you have to dash through, fires rings of bone shards, and raises skeletons at 2/3 and 1/3 health. His eyes turn red when he rages: two spins, waves going both ways. Below half health he rages: faster, double cleaves, double rings. Beating a miniboss drops a treasure chest and opens a **portal to the next floor**, which is harder.
- **Miniboss: The Crypt Hound.** A huge skeletal dog with ghost-fire on its spine. It circles you fast, snaps when you're close (parry the bite), pounces (red circle), and from far away marks a red lane and charges. Dodge and it slams into the wall, **dazed**: your opening. It also breathes a cone of ghost-fire that follows you, and **burrows**: it vanishes into the floor, tunnels toward you, and bursts out under a red circle. It howls up bats at 2/3 and 1/3 health; below half it frenzies (red fire, double bites, double charges that leave burning ground, bone shards on landing).
- **Final boss: The Moon-Eater Golem.** A stone giant with a moonstone core. It sweeps an **eye beam** across the room (pillars block it; or dash through), drops **rocks** (red circles), and pounds the ground to send out **quake rings** (dash through them). At 2/3 and 1/3 health it raises a **crystal shield**: break the pylons around the room to shatter it and stun the Golem. In its last phase the moonstone burns violet: the beam sweeps both ways, it throws rings of moon orbs, and everything is faster.
- **Monsters commit to their attacks.** Once a monster starts winding up (the skeleton raising its sword, the thrall's slam), your normal hits still hurt it but don't stop it: read the warning and dodge, dash or block. Only a **big hit** (a combo finisher, a charged attack, a parry or a strong stun) staggers a monster and cancels its attack. A walking monster flinches from a small hit, but only once every 0.7s, so you can't pin one down forever. **Heavy monsters** (Brute, Drowned Thrall, Gargoyle, Revenant) don't flinch from small hits at all and barely get pushed; big hits stagger them only briefly.
- **Monster sizes:** monsters come in different sizes (rats and slimelets are tiny, skeletons and ghosts about half again your size, brutes, revenants and gargoyles much bigger, the Drowned Thrall two and a half times its sprite size). Their bodies and hitboxes grow with them. Elites are half a size bigger again. Sizes come in steps of a half, and the game draws at twice its pixel resolution, so every art pixel stays a crisp square at any size.
- **Crypt monsters:** **Skeleton** (raises its sword, then slashes), **Skeleton Archer** (aim line, then a fast bone arrow), **Slime** (hops at you, splits into two slimelets), **Bat** (flutters, then dives), **Ghost** (floats through pillars, fades out, reappears and casts slow homing wisps). Older monsters (Brute, Mite) show up from floor 3.
- **Monster numbers ramp up as you go down.** Floor 1's first room has about 4 monsters (5 at most); later and bigger rooms on a floor get a few more; by floor 9 a room holds about 11-14. Wave rooms spread about 30% more over 2-3 waves. Each extra player adds 45%. Deeper floors also swap in harder monsters. Easy monsters (bats, slimes...) stop showing up as you go down.
  - **Floors 1-4, Crypt Rat**: tiny and quick, always in a pack of three. Zigzags around you, crouches for a split second (it flashes), then darts in for a small bite.
  - **Floors 2-6, Drowned Thrall**: a huge bloated corpse, the biggest normal monster. Shambles slowly; up close it raises both arms and smashes the floor in front of it (a circle shows where; parry it to stun it), from farther away it retches a slow glob of black water.
  - **Floors 1-7, Shieldbearer** (Earth): a skeleton behind a tower shield. Hits from the front bounce off (charged hits break through). Its shield turns slowly, so circle behind it, or wait out its shield bash and hit it while the shield is down.
  - **Floors 1-7, Cinder Imp** (Fire): stays back and lobs fire bombs; a red circle shows where each one lands. Two bombs at a time from floor 3.
  - **Floors 4-9, Wraith** (Wind): marks a long lane, then rides the wind straight through you. Two dashes in a row from floor 7.
  - **Floors 4-9, Bog Lurker** (Poison): swims under the floor toward you (can't be hit), bursts up under a red circle, then sits out of the water spitting poison: hit it then.
  - **Floors 5-9, Bone Priest** (Moon): stays far back and raises skeletons. Hit it mid-spell to stop it; kill it and its skeletons fall apart. It blinks away if you get close.
  - **Floors 7-9, Revenant** (Lightning): a dead knight that doesn't flinch while attacking. A three-swing combo (parry any swing to stun it) or a guard-breaking charge down a lane.
  - **Floors 7-9, Gargoyle** (Earth): sits as a stone statue (hits barely scratch it), wakes up, flies around you and dives onto a red circle. It's dazed after landing: that's your opening.
  - **Floors 7-9, Banshee** (Ice): screams out a ring of freezing sound (dash through it; two rings on floors 8-9), throws a fan of icy wisps, and fades out to reappear near you.
- **Farming essences:** every element has monsters that drop its essence (the essence tooltip says which). Fire: Cinder Imps. Ice: Banshees. Lightning: Revenants. Moon: Bone Priests and ghosts. Wind: Wraiths. Poison: Bog Lurkers and slimes. Earth: Shieldbearers and Gargoyles. Elite versions always drop their essence.

## The Geode Hollows
The second dungeon: **9 floors** of glowing crystal caves, with its own rock (uneven stone slabs and boulder walls with crystal seams), crystal clusters instead of pillars, split geodes instead of tombs, crystal sconces and its own music. It starts where the Crypt ends: monsters are as tough on floor 1 as on the Crypt's floor 9 and keep getting tougher. Chests and shops lean on **Rare and Epic** gear, and Hollows monsters drop their materials at **Rare quality or better** (sometimes Epic). New materials: **Raw Quartz**, **Glimmer Silk** and **Glowing Ore**, plus a trophy from each boss.
- **Shardling**: tiny crystal crabs in packs of three. They skitter around you, then dart in.
- **Glimmer Spider**: circles you, then leaps onto a red circle or spits a fan of web.
- **Hollow Delver**: an undead miner. A pickaxe swing up close, lit dynamite from range (a red circle shows where it lands).
- **Glintmoth**: harmless up close, but flings glittering dust at you that bursts a moment later. Step out of the circle.
- **Living Geode**: a rock that barely takes damage while shut (charged hits crack it open). It opens up to fire crystal shards: hit it then.
- **Its own rooms:** crystal groves, a ring of crystals around an obelisk, slanted rows of stalagmites, a glowing underground lake, an old miners' camp, twin split geodes, and a crystal boss arena. Crates and urns become ore crates and crystal nodes.
- **Richer special rooms:** the shop sells Rare and Epic gear, the witch's runes (and runes in chests) come already forged to Tier II, gold is worth 1.5x (and the gambling idol costs more to match), and cursed chests can hold Epic essences.
- **Its own traps** (they hurt monsters too, so lure them in):
  - **Resonance crystals**: tall crystals that hum and glow while a red circle fills, then pulse out a shockwave. The two rows take turns.
  - **Prism lenses**: crystals set in the side walls. A dashed line, then a beam of light across the room.
  - **Stalactites**: you can make them out hanging in the dark above their shadows. Walk under one and it shakes loose (red circle), then drops.
  - **Brittle crystal floor**: patches of glowing violet veins grown into the stone that crack when you step on them and shatter a moment later. Keep moving (dashing over is safe). They grow back.
  - **Mine carts**: rails across the room flash red and rumble, then a cart full of ore comes barreling through.
  - **Volatile geodes**: the Hollows' powder kegs. Hit one and it bursts in a shower of crystal, setting off others nearby.
- **Prism Wisp**: keeps its distance and fires a beam of light down a dashed line, then blinks away.
- **Crystal Sentinel**: a heavy golem. Slams a line of crystal spikes toward you, and stomps if you get close.
- **Geomancer**: a kobold caster that covers other monsters in **crystal armor** (soaks damage until it shatters) or raises spikes under you. Kill it first; it blinks away if you rush it.
- **Prism Knight**: a mirror shield that blocks hits and **deflects arrows** from the front (charged hits break its guard; get behind it), a two-hit sword combo and a shield rush.
- **Miniboss: The Crystal Matriarch.** A giant crystal spider. It leaps onto a red circle and bursts into shards on landing, sprays fans of web, and lays **egg sacs** that hatch into Shardlings (break them first). Below half health it rages: more of everything, plus crystal legs that stab up out of the floor under you.
- **Miniboss: The Gemcutter.** A giant undead miner with a crystal pickaxe. A huge slam in front of him splits the floor into a line of spikes, he throws dynamite at everyone, brings down the ceiling (falling rocks), and charges down a lane: dodge and he hits the wall, **dazed**. Below half health his lantern turns red: faster, and his slams split into three lines.
- **Final boss: The Prism Heart.** A floating crystal heart. Beams of light sweep around the room (stay in the gaps, or dash through), crystal rains from the ceiling, a shockwave rolls out (dash through it) and shards burst in every direction. At 2/3 and 1/3 health it raises **four prisms** that shield it (and fire beams of their own): break them all to expose the heart. Below 1/3 it blazes pink: more beams, faster.

How it's built (`src/room.js`): rooms are placed on a 5x5 grid by growing a random tree from the start (plus a few loops), the boss (or portal) room takes the farthest dead end, and each room picks a template. Special rooms live in `src/specials.js` (templates, the things in them, and the pool with how often each shows up); blessings are in `src/blessings.js`. To add a room type or a new dungeon theme later, add a template to `TEMPLATES` or swap `THEME_CRYPT` and the enemy pool in `buildWaves`.

## Project layout
- `src/account.js`: accounts: online saves (Firebase) with a copy kept in the browser, staying logged in.
- `src/net.js`: multiplayer. Lobbies, the host's world snapshots (after a first full copy, only what changed is sent), joined players' knights and hits, and running code "as" another knight (`ctxRun`).
- `src/weapons.js`: every weapon's moves and numbers, plus equip rules. **Start here to tune combat.**
- `src/player.js`: movement, dash, and running weapon actions (swings, smashes, charges, arrows, block/parry).
- `src/enemies.js`: enemy AI (including the miniboss), crates/urns, projectiles, material drops.
- `src/crypt_sprites.js`: pixel art for the crypt monsters, props and the Warden.
- `src/forest.js`: the forest around the Workshop: glades, trails, trees, darkness, mist and fireflies.
- `src/story.js`: the opening, the Workshop scenes, the Moon's words, the lessons, and who everyone is waiting for (`G.held`).
- `src/workshop.js`: the Workshop: the glades each stage opens and what stands in them, the training yard, shard shop, sparring ring, trophy hall and moon pool.
- `src/dungeons.js`: the list of dungeons (name, gear range, difficulty, colors) and the dungeon menu at the Workshop portal. **Add a new dungeon here first.**
- `src/hollows.js`: the Geode Hollows' monsters and bosses (stats, behavior, and their hazards: spikes, dynamite, beams). `src/hollows_sprites.js`: their pixel art. `src/hollows_look.js`: the cave's look (rock, crystals, crystal props). `src/hollows_rooms.js`: its room layouts and traps.
- `src/world.js`: tile collision, sliding along walls, steering around pillars.
- `src/armor.js`: armor pieces, protection and speed.
- `src/acc_data.js`: every accessory (stats, ability, colors). `src/accessories.js`: what the abilities do and how capes and charms are drawn.
- `src/skills.js`: rune skills, spell effects and enemy statuses (burn, chill, freeze).
- `src/forge.js`: forge menu, recipes, upgrade pools and rolling, scrapping.
- `src/upicons.js`: small pixel icons for every forge upgrade.
- `src/materials.js`: forging materials and the developer chest loot.
- `src/ui.js`: inventory screen and weapon HUD.
- `src/room.js`: the dungeon generator, room templates, crypt art, traps, waves, minimap, the secret wall.
- `src/specials.js`: the special rooms (shop, witch, gambling, cursed vault, trial, duel, altars, adventurer, mimic, secret room).
- `src/blessings.js`: moon altar pacts and adding up every buff (pacts, the tree, Moon Surge, Eclipse).
- `src/corruption.js`: the corruption bar, Moon Surge, moon-touched monsters and their remains, the shadow (AI and drawing), the Moonstone in the Workshop.
- `src/pets.js`: the moon pets: who they are, how they fight, their talents and pictures. **Tune pets here.** `src/ranch.js`: their ranch in the Workshop (bait, upgrades, the collection book) and what they get up to there.
- `src/curses.js`: what happens when the corruption bar fills (all but the shadow).
- `src/fire.js`: all fire (flames, fire walls and rings, explosions, fireballs, breath, burnt floor), worked out as five-colour pixel art.
- `src/glow.js`: the soft glow around plants, crystals and candles.
- `src/moontree.js`: the skill tree's nodes and stats. `src/treeui.js`: its menu.
- `src/weapon_art.js`: pixel art for the rare, epic and legendary weapon variants.
- `src/sprites.js`: all pixel art (text grids and generated weapons).
- `src/fx.js`, `src/sfx.js`: slashes, particles, damage numbers, banners, synthesized sound effects (layered foley: noise, impacts, metal, bells, reverb; no audio files).
- `src/music.js`: loads and plays the recorded tracks in `assets/music`, picking the right one every frame.

No build step. To run it locally, serve the folder with any static web server (ES modules don't load from `file://`).

## Loading fast

- `sw.js` keeps a copy of the game in each player's browser. When the page opens it only fetches `files.json` (every file and its fingerprint) and downloads what changed, so updates still show up on the next reload.
- Players get small lossless `.webp` copies of the `.png` art. On `localhost` the game uses the `.png` files directly, so art edits show right away (`?webp` uses the copies, `?keep` turns `sw.js` on).
- **Always publish with `bash tools/ship.sh "what changed"`.** It runs `tools/build.sh` (new `.webp` copies, the file list in `index.html`, `files.json`). Without it, players would keep getting the old files.
