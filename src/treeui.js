// The Moonstone skill tree menu (the tree itself is in moontree.js).

import { G } from './state.js';
import { SHARD, have, matIconURL } from './materials.js';
import { sfx } from './sfx.js';
import { BRANCHES, NODE_OF, owns } from './moontree.js';

// ---------------- the menu
const $ = id => document.getElementById(id);
let msg = '';
const canBuy = n => !owns(n.id) && (n.i === 0 || owns(n.branch.nodes[n.i - 1].id)) && have(SHARD) >= n.cost;
function render() {
  $('t-shards').innerHTML = `<img src="${matIconURL(SHARD)}" alt="">${have(SHARD)}`;
  $('t-cols').innerHTML = BRANCHES.map(b => `<div class="tcol" style="--bc:${b.color}"><h4>${b.name}</h4>` + b.nodes.map((n0, i) => {
    const n = NODE_OF(n0.id), own = owns(n.id), open = i === 0 || owns(b.nodes[i - 1].id);
    return (i ? `<i class="tlink ${own ? 'on' : ''}"></i>` : '') +
      `<div class="tnode ${own ? 'own' : open ? 'open' : 'locked'} ${canBuy(n) ? 'buy' : ''}" data-node="${n.id}">` +
      `<b>${n.name}</b><p>${n.desc}</p>${own ? '<span class="tcost owned">UNLOCKED</span>' : `<span class="tcost ${have(SHARD) >= n.cost ? '' : 'short'}"><img src="${matIconURL(SHARD)}" alt="">${n.cost}</span>`}</div>`;
  }).join('') + '</div>').join('');
  $('t-hint').textContent = msg;
}
export function openTree() {
  G.treeOpen = true; msg = 'Click an unlocked step to buy it. Each branch opens in order.';
  render(); $('moontree').classList.add('show'); sfx.chime();
}
export function closeTree() { if (!G.treeOpen) return; G.treeOpen = false; $('moontree').classList.remove('show'); G.onTreeClose?.(); }
export function initTree() {
  $('moontree').addEventListener('mousedown', e => {
    e.stopPropagation();
    if (e.target.id === 't-close') { closeTree(); return; }
    const el = e.target.closest('[data-node]');
    if (!el) return;
    const n = NODE_OF(el.dataset.node);
    if (owns(n.id)) { msg = n.name + ' is already yours.'; }
    else if (!(n.i === 0 || owns(n.branch.nodes[n.i - 1].id))) { msg = 'Unlock ' + n.branch.nodes[n.i - 1].name + ' first.'; sfx.fizzle(); }
    else if (have(SHARD) < n.cost) { msg = `You need ${n.cost} Moonstone Shards for ${n.name}.`; sfx.fizzle(); }
    else {
      G.materials[SHARD] -= n.cost; (G.tree = G.tree || {})[n.id] = true;
      msg = n.name.toUpperCase() + ' UNLOCKED: ' + n.desc; sfx.chargeFull(); sfx.crystal();
      G.player?.refreshStats?.();
    }
    render();
  });
}
