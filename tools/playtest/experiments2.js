// Sensitivity runs: a "fighter" agent that only retreats from expected heavy losses,
// and a signal-chasing agent for the discovery numbers.
'use strict';
const { BASE, STD_AUG, ARCHETYPES, WEAPON_NAMES, AUG_IDS } = require('./experiments.js');
const FIGHT = { forecastMargin: 1.6 };
function list() {
  const out = [];
  for (let w = 0; w < 10; w++) out.push({ exp: 'weapon_forced_fighter', name: WEAPON_NAMES[w], n: 1000, cfg: { ...BASE, ...FIGHT, aug: STD_AUG, forceWeapon: w, loyal: true, name: 'fighter-forced:' + WEAPON_NAMES[w] } });
  out.push({ exp: 'aug_forced_fighter', name: 'none', n: 1000, cfg: { ...BASE, ...FIGHT, aug: { none: true, maxDesync: 60 }, name: 'fighter-aug:none' } });
  for (const id of AUG_IDS) out.push({ exp: 'aug_forced_fighter', name: id, n: 1000, cfg: { ...BASE, ...FIGHT, aug: { none: true, maxDesync: ['spine', 'core', 'cortex', 'parasite'].includes(id) ? 100 : 60 }, forceAugs: [id], name: 'fighter-aug:' + id } });
  out.push({ exp: 'signal_chaser', name: 'brawler_signal_chaser', n: 1500, cfg: { ...BASE, ...ARCHETYPES.brawler, signalWeight: 12, name: 'brawler_signal_chaser' } });
  for (const [k, v] of Object.entries(ARCHETYPES)) out.push({ exp: 'archetype_fighter', name: k, n: 1000, cfg: { ...BASE, ...FIGHT, ...v, name: 'fighter:' + k } });
  return out;
}
module.exports = { list };
