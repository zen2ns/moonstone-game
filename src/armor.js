// Armor: helmet, chestplate and boots in three weights.
//   light  = leather   (little protection, no slowdown)
//   medium = chainmail (more protection, a touch slower)
//   heavy  = plate     (most protection, slower)
// `def` is the % of incoming damage each piece blocks. `speed` changes move speed (dash is unaffected).
// Some pieces grant a skill. Skills go on fixed keys by slot: helmet -> Q, chest -> E, boots -> C.

import { G, dist } from './state.js';
import { spark, ring, dust, addText } from './fx.js';
import { sfx } from './sfx.js';

export const SKILL_KEY = { helmet: 'Q', chest: 'E', boots: 'C' };

export const ARMOR = {
  // ---- light: leather
  leather_cap:    { name: 'Leather Cap',    slot: 'helmet', tier: 'light',  def: 3,  speed: 0 },
  leather_vest:   { name: 'Leather Vest',   slot: 'chest',  tier: 'light',  def: 5,  speed: 0,     skill: 'secondWind' },
  leather_boots:  { name: 'Leather Boots',  slot: 'boots',  tier: 'light',  def: 2,  speed: 0.03,  skill: 'quickstep' },
  // ---- medium: chainmail
  chain_coif:     { name: 'Chain Coif',     slot: 'helmet', tier: 'medium', def: 6,  speed: -0.02, skill: 'battleCry' },
  chain_hauberk:  { name: 'Chain Hauberk',  slot: 'chest',  tier: 'medium', def: 10, speed: -0.03 },
  chain_greaves:  { name: 'Chain Greaves',  slot: 'boots',  tier: 'medium', def: 5,  speed: -0.02 },
  // ---- heavy: plate
  iron_helm:      { name: 'Iron Helm',      slot: 'helmet', tier: 'heavy',  def: 9,  speed: -0.04 },
  plate_cuirass:  { name: 'Plate Cuirass',  slot: 'chest',  tier: 'heavy',  def: 15, speed: -0.06, skill: 'bulwark' },
  iron_sabatons:  { name: 'Iron Sabatons',  slot: 'boots',  tier: 'heavy',  def: 7,  speed: -0.04, skill: 'stomp' },
};
for (const [k, a] of Object.entries(ARMOR)) a.key = k;

export const TIER_NAME = { light: 'Light · Leather', medium: 'Medium · Chainmail', heavy: 'Heavy · Plate' };

// ---- Skills (kept weak on purpose; these are starter pieces)
export const SKILLS = {
  secondWind: {
    name: 'Second Wind', cd: 15, desc: 'Heal 10 HP',
    use(p) {
      p.heal(10);
      spark(p.x, p.y, 14, '#7dff9a', 14, 70);
      ring(p.x, p.y, '#7dff9a', 1, 18, 0.35);
      sfx.crystal();
    },
  },
  quickstep: {
    name: 'Quickstep', cd: 10, desc: 'Refresh your dash and move 30% faster for 2.5s',
    use(p) {
      p.dashCd = 0;
      p.hasteT = 2.5;
      dust(p.x, p.y, 6);
      ring(p.x, p.y, '#ffe066', 1, 16, 0.25);
      sfx.dash();
    },
  },
  battleCry: {
    name: 'Battle Cry', cd: 12, desc: 'Stun nearby enemies for 0.5s and push them back',
    use(p) {
      ring(p.x, p.y - 8, '#ffffff', 2, 48, 0.3);
      ring(p.x, p.y - 8, '#ffb347', 1, 40, 0.4);
      addText(p.cx, p.cy - 20, 'HAA!', '#ffb347', true);
      for (const e of G.enemies) {
        if (e.dead) continue;
        const d = dist(p.x, p.y, e.x, e.y);
        if (d > 48 + e.r) continue;
        const l = d || 1;
        e.hurt(0, (e.x - p.x) / l, (e.y - p.y) / l, 120, false, 0.5);
      }
      sfx.guardBreak();
    },
  },
  bulwark: {
    name: 'Bulwark', cd: 15, desc: 'Take 50% less damage for 3s',
    use(p) {
      p.bulwarkT = 3;
      ring(p.x, p.y - 10, '#cfd6ea', 2, 22, 0.3);
      spark(p.cx, p.cy, 0, '#cfd6ea', 10, 80);
      sfx.block();
    },
  },
  stomp: {
    name: 'Stomp', cd: 8, desc: 'Stamp the ground: 8 damage and knockback around you',
    use(p) {
      ring(p.x, p.y, '#ffffff', 2, 34, 0.25);
      dust(p.x, p.y, 12, '#8c7f78');
      for (const e of G.enemies) {
        if (e.dead) continue;
        const dx = e.x - p.x, dy = (e.y - p.y) / 0.7, d = Math.hypot(dx, dy);
        if (d > 34 + e.r) continue;
        const l = d || 1;
        e.hurt(8, dx / l, dy / l, 190, true, 0.3);
      }
      sfx.slam();
      p.landT = 0.12;
      G.shake = Math.max(G.shake, 1.5);
    },
  },
};

export const armorDef = slot => {
  const it = G.items.find(i => i.id === G.equip[slot]);
  return it ? ARMOR[it.type] || null : null;
};

// Total protection (0..1) and move-speed multiplier from everything worn.
export function armorStats() {
  let def = 0, speed = 0;
  for (const s of ['helmet', 'chest', 'boots']) { const a = armorDef(s); if (a) { def += a.def; speed += a.speed; } }
  return { def: def / 100, speed: 1 + speed };
}

// The skill on Q / E / C right now (or null).
export function skillFor(slot) {
  const a = armorDef(slot);
  return a && a.skill ? { slot, key: SKILL_KEY[slot], id: a.skill, ...SKILLS[a.skill] } : null;
}
