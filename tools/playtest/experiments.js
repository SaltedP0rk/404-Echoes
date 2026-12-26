// Experiment definitions. Every config runs through agent.js on the real game code.
'use strict';
const BASE = { spReserve: 10, campHp: 0.7, signalWeight: 3, bossLevel: 6, maxDepth: 150 };
const STD_AUG = { priority: ['plate', 'muscle', 'regulator', 'reflex', 'optic', 'tendons', 'interface', 'motor', 'spectral', 'damp'], maxDesync: 60, buyCapacity: false };

const ARCHETYPES = {
  unaugmented: { aug: { none: true }, endingPref: ['Human'] },
  witness: { aug: { max: 3, priority: ['plate', 'regulator', 'muscle', 'reflex', 'optic', 'tendons'], maxDesync: 40, blindMaxDesync: 30 }, endingPref: ['Witness', 'Human'] },
  brawler: { aug: { priority: ['muscle', 'plate', 'reflex', 'motor', 'regulator', 'tendons', 'optic', 'damp'], avoid: ['core', 'spine', 'parasite', 'cortex'], maxDesync: 60, buyCapacity: true, schemaReserve: 2 }, endingPref: ['Inheritor', 'Witness'] },
  impact_striker: { aug: { priority: ['impact', 'reflex', 'regulator', 'plate', 'motor', 'tendons', 'spectral', 'damp'], avoid: ['core', 'spine', 'parasite', 'cortex', 'muscle'], maxDesync: 60, buyCapacity: true, schemaReserve: 2 }, endingPref: ['Inheritor', 'Witness'] },
  netrunner: { aug: { priority: ['interface', 'reflex', 'regulator', 'spectral', 'optic', 'tendons', 'plate', 'motor'], avoid: ['core', 'spine', 'parasite', 'cortex', 'suppressor'], maxDesync: 60, buyCapacity: true, schemaReserve: 2 }, spendSchemaFreely: false, endingPref: ['Inheritor', 'Witness'] },
  foreign_host: { aug: { priority: ['spine', 'core', 'cortex', 'parasite', 'interface', 'muscle', 'plate', 'anchors', 'optic'], blind: true, overload: true, greedy: false, maxDesync: 100, embraceDesync: true, buyCapacity: true }, endingPref: ['Unknown', 'Inheritor'] },
  greedy: { aug: { priority: [], blind: true, overload: true, greedy: true, maxDesync: 80 }, endingPref: ['Unknown', 'Inheritor', 'Witness'] },
  explorer: { aug: { priority: ['lung', 'anchors', 'spectral', 'tendons', 'plate', 'regulator', 'reflex', 'optic'], avoid: ['core', 'spine', 'parasite', 'cortex'], maxDesync: 60, buyCapacity: true, schemaReserve: 2 }, secretBonus: 60, endingPref: ['Inheritor', 'Witness'] }
};

const WEAPON_NAMES = ['Rebar blade', 'Servo cleaver', 'Arc prod', 'Industrial cutter', 'Pneumatic driver', 'Induction rod', 'Recursive edge', 'Resonance hammer', 'Tether lance', 'Null instrument'];
const AUG_IDS = ['optic', 'plate', 'reflex', 'muscle', 'regulator', 'damp', 'interface', 'core', 'spine', 'parasite', 'spectral', 'impact', 'tendons', 'anchors', 'lung', 'motor', 'suppressor', 'cortex'];

function list() {
  const out = [];
  for (const [k, v] of Object.entries(ARCHETYPES)) out.push({ exp: 'archetype', name: k, n: 1500, cfg: { ...BASE, ...v, name: k } });
  for (let w = 0; w < 10; w++) out.push({ exp: 'weapon_forced', name: WEAPON_NAMES[w], n: 1500, cfg: { ...BASE, aug: STD_AUG, forceWeapon: w, loyal: true, name: 'forced:' + WEAPON_NAMES[w] } });
  out.push({ exp: 'aug_forced', name: 'none', n: 1500, cfg: { ...BASE, aug: { none: true, maxDesync: 60 }, name: 'aug:none' } });
  for (const id of AUG_IDS) out.push({ exp: 'aug_forced', name: id, n: 1500, cfg: { ...BASE, aug: { none: true, maxDesync: id === 'spine' || id === 'core' || id === 'cortex' || id === 'parasite' ? 100 : 60 }, forceAugs: [id], name: 'aug:' + id } });
  return out;
}
module.exports = { list, ARCHETYPES, BASE, STD_AUG, WEAPON_NAMES, AUG_IDS };
