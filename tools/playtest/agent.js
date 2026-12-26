// Heuristic playtest agent for 404 // ECHOES. It only acts through the game's own
// action functions and only takes actions whose UI button would be enabled.
'use strict';
const { createGame } = require('./env.js');

const EXPOSE = `({get s(){return s}, has, aug, AUG, weapons, enemies, rooms, entryRisk, enemyIntent,
 incomingDamage, heavyCost, intrusionCost, weaponSkill, restRisk, cyberLoad, capacityCost, conflict,
 bodyOf, currentSource, signalDelta, eventOptions, technicalTasks, techOptions, costs, endingChoices,
 harborAccess, cityAccess, foreignEligible, regionCount, fullHost, FAB_COST, HARBOR_INDEX, CITY_INDEX,
 strikeWear, heavyWear, analysisCost, disturbanceRisk, SOURCES, BODY, regionAt, clamp, activity,
 get menu(){return __menu}})`;

const ACT_BAND = { 'VERY LOW': 5, LOW: 15, MODERATE: 28, HIGH: 45, 'VERY HIGH': 70 };

function weaponIndexByName(G, name) { return G.weapons.findIndex(w => w.name === name); }

function runAgent(seed, cfg) {
  const g = createGame(seed);
  const G = g.run(EXPOSE);
  const A = g.ctx; // game action functions
  const S = () => G.s;
  const maxDepth = cfg.maxDepth || 150;
  const res = {
    seed, cfg: cfg.name, group: cfg.group || cfg.name,
    roomsEntered: {}, roomsOffered: {}, sourcesArrived: {}, sourcesResolved: {}, sourcesSkipped: {},
    fights: [], weaponsFound: {}, weaponsEquipped: {}, weaponRooms: {}, augFound: [], installs: [],
    ending: null, endingDepth: null, death: null, depth: 0, steps: 0, level: 1, kills: 0,
    bossFights: 0, bossKills: 0, secretRoutesOpened: {}, fabricated: [], firstSourceDepth: {},
    maxDesync: 0, levelUps: 0, capacityUps: 0
  };
  const inc = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };

  // ---------- forced setups for controlled experiments ----------
  {
    const s = S();
    if (cfg.forceWeapon != null) {
      s.weapon = G.weapons[cfg.forceWeapon];
      s.wi = 100;
    }
    if (cfg.forceAugs) for (const id of cfg.forceAugs) {
      s.augments.push(id); s.identified.push(id); s.installed.push(id); s.found++;
    }
  }

  // ---------- bookkeeping ----------
  let fight = null;
  let lastRoomName = null;
  const seenAugs = new Set();
  const trackAfter = () => {
    const s = S();
    for (const id of s.augments) if (!seenAugs.has(id)) { seenAugs.add(id); if (!(cfg.forceAugs || []).includes(id)) res.augFound.push({ id, depth: s.depth }); }
    res.maxDesync = Math.max(res.maxDesync, s.desync);
    if (s.mode === 'fight' && !fight) {
      fight = { enemy: s.enemy.name, boss: !!s.enemy.boss, depth: s.depth, weapon: s.weapon.name, hp0: s.hp,
        ehp: s.enemy.max, turns: 0, dealt: 0, weaponDealt: 0, taken: 0, actions: {}, installed: s.installed.slice(), level: s.level };
      if (fight.boss) res.bossFights++;
    }
  };
  const endFight = outcome => {
    if (!fight) return;
    fight.outcome = outcome; fight.hp1 = S().hp;
    res.fights.push(fight);
    if (outcome === 'kill' && fight.boss) res.bossKills++;
    fight = null;
  };
  const wValue = (w, wi) => w.power * (0.45 + 0.55 * wi / 100) + (cfg.weaponBonus ? (cfg.weaponBonus(w) || 0) : 0);

  // ---------- combat ----------
  function combatAction() {
    const s = S(), e = s.enemy;
    const intent = G.enemyIntent(e);
    const ic = G.intrusionCost();
    const skill = G.weaponSkill();
    const cdMod = Number(G.has('reflex'));
    let power = Math.max(2, Math.round(s.weapon.power * (0.45 + 0.55 * s.wi / 100))) + Math.floor((s.level - 1) / 2);
    if (G.has('muscle')) power = Math.round(power * 1.25);
    if (G.has('spine')) power = Math.round(power * (1 + s.desync / 200));
    let wp = s.weapon.kind === 'recursiveEdge' ? Math.round(power * (1 + s.desync / 200)) : power;
    const expo = e.exposed > 0 ? 1.25 : 1;
    const shellMul = e.shell ? 0.55 : 1;
    const can = {
      strike: true,
      heavy: !s.heavy && s.sp >= G.heavyCost(),
      brace: !s.brace && s.sp >= 3 + ic,
      recover: true,
      shock: G.has('interface') && !s.shock && s.sp >= 6 + ic,
      recursive: G.has('spine') && s.desync >= 75 && !s.shock && s.sp >= 8 + ic,
      impact: G.has('impact') && !s.heavy && s.sp >= 6 + ic,
      counter: G.has('motor') && !s.brace && s.sp >= 5 + ic,
      retreat: !e.boss && s.sp >= (G.has('tendons') ? 3 : 5),
      skill: skill && !(e.weaponCd > 0) && s.sp >= skill.cost + ic && s.wi >= skill.wear
    };
    const dmgOf = {
      strike: Math.floor((wp + 1) * expo * shellMul),
      heavy: Math.floor(Math.round(wp * (s.weapon.kind === 'driver' ? 2 : 1.65)) * expo * (s.weapon.kind === 'driver' ? 1 : shellMul)),
      impact: Math.floor(Math.round(wp * 1.35) * expo),
      shock: Math.floor((4 + s.level) * expo * shellMul),
      recursive: Math.floor(Math.round(power * 1.5) * expo * shellMul),
      fracture: Math.floor((wp + 1) * expo * shellMul)
    };
    const damaging = intent === 'attack' || intent === 'heavy';
    let incoming = damaging ? G.incomingDamage(e, intent, 2) : 0;
    if (damaging && e.restrained > 0) incoming = Math.max(1, Math.floor(incoming * 0.6));
    const inductionReady = s.weapon.kind === 'induction' && ((e.weaponHits || 0) % 3 === 2);
    const pick = t => t;

    // 1. Imminent host override: only brace or retreat resist it.
    if (e.hijackPending && s.installed.length && s.desync >= 50) {
      if (can.brace) return pick('brace');
      if (can.retreat && s.hp < incoming * 2) return pick('retreat');
    }
    // 2. Can we finish it now?
    const killers = [];
    if (dmgOf.strike >= e.hp) killers.push('strike');
    if (can.impact && dmgOf.impact >= e.hp) killers.push('impact');
    if (can.heavy && dmgOf.heavy >= e.hp) killers.push('heavy');
    if (can.recursive && dmgOf.recursive >= e.hp) killers.push('recursive');
    if (can.shock && dmgOf.shock >= e.hp) killers.push('shock');
    if (killers.length) return killers[0];

    // 3. Lethal or very dangerous incoming hit.
    if (damaging && incoming >= s.hp) {
      if (s.weapon.kind === 'arc' && intent === 'heavy') return 'strike';
      if (inductionReady) return 'strike';
      if (can.skill && skill.id === 'invert') return 'invert';
      if (can.shock) return 'shock';
      if (can.recursive) return 'recursive';
      if (can.counter && Math.floor(incoming * 0.35) < s.hp) return 'counter';
      if (can.brace && Math.floor(incoming * 0.35) < s.hp) return 'brace';
      if (can.retreat) return 'retreat';
    }
    // 4a. Forecast: retreat from fights the agent expects to lose.
    if (can.retreat && cfg.forecast !== false) {
      const avgDmg = Math.max(1, (dmgOf.strike + (can.heavy ? dmgOf.heavy : dmgOf.strike)) / 2);
      const turns = Math.ceil(e.hp / avgDmg);
      const perAtk = Math.max(1, G.incomingDamage(e, 'attack', 1));
      const perHeavy = Math.max(1, G.incomingDamage(e, 'heavy', 1));
      const expected = turns * (perAtk + perHeavy) / 3 * (e.restrained ? 0.8 : 1);
      if (expected >= s.hp * (cfg.forecastMargin || 0.9) && damaging) return 'retreat';
    }
    // 4. Low HP bail-out against a healthy enemy.
    if (can.retreat && cfg.retreatHp && s.hp <= s.maxHp * cfg.retreatHp && e.hp > dmgOf.strike * 3 && damaging) return 'retreat';

    // 5. Charged attack incoming: interrupt or mitigate.
    if (intent === 'heavy') {
      if (s.weapon.kind === 'arc') return 'strike';
      if (inductionReady) return 'strike';
      if (can.skill && skill.id === 'invert') return 'invert';
      if (can.shock) return 'shock';
      if (can.recursive) return 'recursive';
      if (can.skill && skill.id === 'restrain' && !e.restrained) return 'restrain';
      if (can.counter) return 'counter';
      if (can.brace && incoming >= s.hp * 0.25) return 'brace';
    }
    // 6. Interrupt repairs.
    if (intent === 'repair') {
      if (can.heavy) return 'heavy';
      if (can.impact) return 'impact';
      if (s.weapon.kind === 'arc' || inductionReady) return 'strike';
      if (can.shock) return 'shock';
      if (can.skill && skill.id === 'invert') return 'invert';
    }
    // 7. Shell up: bypass or pop it cheaply.
    if (e.shell) {
      if (can.heavy && s.weapon.kind === 'driver') return 'heavy';
      if (can.impact) return 'impact';
      return 'strike';
    }
    // 8. Setup skills.
    if (can.skill && skill.id === 'fracture' && e.hp > dmgOf.strike * 2) return 'fracture';
    if (can.skill && skill.id === 'restrain' && !e.restrained && e.hp > dmgOf.strike * 2) return 'restrain';
    if (can.skill && skill.id === 'invert' && intent === 'guard') return 'invert';
    // 9. Use quiet turns to recover stamina.
    if (!damaging && s.sp < Math.min(G.heavyCost(), 10) && intent !== 'repair') return 'recover';
    // 10. Damage.
    if (can.recursive && e.hp > dmgOf.strike) return 'recursive';
    if (can.heavy && s.sp - G.heavyCost() >= 3) return 'heavy';
    if (can.impact && s.sp - 6 >= 3) return 'impact';
    if (damaging && can.counter && s.sp >= 10) return 'counter';
    if (intent === 'charge' && can.shock && s.sp >= 12) return 'shock';
    return 'strike';
  }

  function doCombat() {
    const s = S(), e = s.enemy;
    let act = combatAction();
    const hp0 = s.hp, ehp0 = e.hp, wName = s.weapon.name;
    const sp0 = s.sp, depthNow = s.depth;
    A.attack(act);
    const s2 = S();
    if (s2.sp === sp0 && s2.hp === hp0 && s2.mode === 'fight' && s2.enemy === e && e.hp === ehp0 && e.turn === undefined) { /* noop */ }
    if (fight) {
      fight.turns++;
      inc(fight.actions, act);
      const dealt = ehp0 - (s2.enemy === e ? e.hp : 0);
      const dealtReal = s2.mode === 'fight' ? ehp0 - e.hp : ehp0 - Math.max(0, e.hp);
      fight.dealt += Math.max(0, dealtReal);
      if (['strike', 'heavy', 'impact', 'counter', 'fracture', 'invert'].includes(act)) fight.weaponDealt += Math.max(0, dealtReal);
      fight.taken += Math.max(0, hp0 - s2.hp);
    }
    if (s2.mode === 'dead') {
      endFight('death');
      res.death = { enemy: e.name, depth: depthNow, boss: !!e.boss };
    } else if (s2.mode !== 'fight') {
      endFight(s2.retreated && e.hp > 0 ? 'retreat' : 'kill');
    }
  }

  // ---------- loot ----------
  function doLoot() {
    const s = S(), L = s.loot;
    if (L.type === 'weapon') {
      inc(res.weaponsFound, L.item.name);
      if (cfg.forceWeapon != null && cfg.loyal) return A.equip(false);
      const nv = wValue(L.item, L.integrity), cv = wValue(s.weapon, s.wi);
      if (nv > cv * (cfg.switchMargin || 1.08)) { inc(res.weaponsEquipped, L.item.name); return A.equip(true); }
      const stored = s.inventory.filter(x => x.type === 'weapon').length;
      if (stored < 2 && nv > cv * 0.8) return A.equip('store');
      return A.equip(false);
    }
    const nv = L.item.def * L.integrity / 100, cv = s.armor.def * s.ai / 100;
    if (nv > cv) return A.equip(true);
    return A.equip(false);
  }

  // ---------- cyberware ----------
  function wantsAug(id) {
    const pol = cfg.aug || {};
    if (pol.none) return false;
    if (pol.max != null && S().installed.length >= pol.max) return false;
    if (pol.only) return pol.only.includes(id);
    if (pol.avoid && pol.avoid.includes(id)) return false;
    return true;
  }
  function augRank(id) {
    const pr = (cfg.aug && cfg.aug.priority) || [];
    const i = pr.indexOf(id);
    return i < 0 ? 100 : i;
  }
  function cyberRoutine() {
    const s = S();
    const pol = cfg.aug || {};
    if (pol.none && !(pol.calibrate)) return;
    A.openCyber();
    if (S().mode !== 'cyber') return;
    // Keep DESYNC in band.
    const maxD = pol.maxDesync != null ? pol.maxDesync : 70;
    while (S().desync > maxD && S().schema >= 2 && S().desync > 0) { A.cyberAct('calibrate'); }
    // Candidates
    for (let guard = 0; guard < 10; guard++) {
      const st = S();
      const cands = st.augments.filter(id => !G.has(id) && !G.conflict(id) && wantsAug(id))
        .filter(id => {
          // pick the better item per region by priority
          const region = G.bodyOf(id);
          const better = st.augments.filter(x => x !== id && !G.has(x) && G.bodyOf(x) === region && wantsAug(x) && augRank(x) < augRank(id));
          return !better.length || pol.greedy;
        })
        .sort((a, b) => augRank(a) - augRank(b));
      if (!cands.length) break;
      const id = cands[0], a = G.aug(id);
      const known = st.identified.includes(id);
      if (!known && !pol.blind) {
        if (st.schema >= 2 + a.cost || (st.schema >= 2 && pol.identifyFirst)) { A.cyberAct('identify', id); continue; }
        break;
      }
      const over = G.cyberLoad() + a.load > st.capacity;
      if (over && !pol.overload) {
        const c = G.capacityCost();
        if (c && st.capacity < 16 && st.schema >= c) { A.cyberAct('capacity'); res.capacityUps++; continue; }
        break;
      }
      if (st.schema < a.cost) break;
      if (!known && (st.desync + 15) > (pol.blindMaxDesync != null ? pol.blindMaxDesync : 100)) break;
      A.cyberAct('install', id); A.cyberAct('confirm', id);
      if (G.has(id)) res.installs.push({ id, depth: S().depth, blind: !known });
      else break;
    }
    // spare schema into capacity if policy says so
    if (pol.buyCapacity) {
      const c = G.capacityCost();
      if (c && S().capacity < 16 && S().schema >= c + (pol.schemaReserve || 0)) { A.cyberAct('capacity'); res.capacityUps++; }
    }
    A.cyberAct('back');
  }

  // ---------- camp ----------
  function campNeeds() {
    const s = S();
    const pol = cfg.aug || {};
    const lvl = s.xp >= 4 + s.level;
    const hurt = s.hp < s.maxHp * (cfg.campHp || 0.55) && s.rations > 0;
    const repair = s.scrap >= 2 && (s.wi <= 60 || s.ai <= 40);
    const install = !pol.none && s.augments.some(id => !G.has(id) && !G.conflict(id) && wantsAug(id) && s.schema >= G.aug(id).cost);
    const des = s.desync > (pol.maxDesync != null ? pol.maxDesync : 70) && (s.rations > 0 || s.schema >= 2);
    const inv = s.inventory.some(x => x.type === 'weapon' && wValue(x.item, x.integrity) > wValue(s.weapon, s.wi) * 1.08 && !(cfg.loyal && cfg.forceWeapon != null));
    return { lvl, hurt, repair, install, des, inv, any: lvl || hurt || repair || install || des || inv };
  }
  let campedAtDepth = -1;
  function doCamp() {
    campedAtDepth = S().depth;
    A.camp();
    if (S().mode !== 'camp') return;
    const pol = cfg.aug || {};
    let s = S();
    // level ups
    while (s.xp >= 4 + s.level) { A.campAct('level'); res.levelUps++; s = S(); }
    // rest
    const wantRest = () => { const st = S(); return st.rations > 0 && (st.hp < st.maxHp * 0.8 || st.sp < st.maxSp * 0.4 || st.desync > (pol.maxDesync != null ? pol.maxDesync : 70)); };
    if (wantRest()) {
      const st = S();
      const safe = st.shelter || G.restRisk() <= (cfg.restRisk || 18) || st.hp < st.maxHp * 0.35;
      if (safe) {
        A.campAct('rest');
        if (S().mode === 'fight') { trackAfter(); return; }
      }
    }
    // equip best stored weapon
    s = S();
    if (!(cfg.loyal && cfg.forceWeapon != null)) {
      const ws = s.inventory.map((x, i) => [x, i]).filter(([x]) => x.type === 'weapon');
      let best = null;
      for (const [x, i] of ws) if (wValue(x.item, x.integrity) > wValue(s.weapon, s.wi) * 1.08 && (!best || wValue(x.item, x.integrity) > wValue(best[0].item, best[0].integrity))) best = [x, i];
      if (best) { A.inventoryAct(best[1], 'equip'); inc(res.weaponsEquipped, S().weapon.name); }
    }
    // dismantle surplus inventory
    s = S();
    for (let k = s.inventory.length - 1; k >= 0; k--) {
      const x = S().inventory[k];
      const wCount = S().inventory.filter(y => y.type === 'weapon').length;
      if (x.type === 'armor' || (x.type === 'weapon' && (wCount > 2 || (cfg.loyal && cfg.forceWeapon != null)))) A.inventoryAct(k, 'scrap');
    }
    // repairs
    for (let k = 0; k < 6; k++) { s = S(); if (s.scrap >= 2 && s.wi <= 75) A.campAct('weapon'); else break; }
    for (let k = 0; k < 4; k++) { s = S(); if (s.scrap >= 4 && s.ai <= 55) A.campAct('armor'); else break; }
    cyberRoutine();
    if (S().mode === 'camp') A.campAct('leave');
  }

  // ---------- route choice ----------
  function chooseRoute() {
    const s = S();
    if (s.signal === 0) A.reacquire();
    const exact = G.has('optic') || G.has('spectral') || s.triangulated;
    const lowHp = s.hp < s.maxHp * 0.5;
    let best = null, bestScore = -1e9;
    for (const r of s.choices) {
      const d = G.signalDelta(r);
      if (d === 0 || Math.abs(d) > 10) continue;
      if (r.i === G.HARBOR_INDEX && (!r.harbor || !G.harborAccess() || s.signal + r.delta >= 100)) continue;
      if (r.i === G.CITY_INDEX && (!r.city || !G.cityAccess() || s.signal + r.delta >= 100)) continue;
      const room = G.rooms[r.i];
      inc(res.roomsOffered, room.name);
      const ns = G.clamp(s.signal + r.delta, 0, 100);
      let risk = G.entryRisk(room, ns);
      if (!exact) risk = ACT_BAND[G.activity(risk)];
      let score = d * (cfg.signalWeight != null ? cfg.signalWeight : 2.0) - risk * (lowHp ? 1.6 : 0.8);
      if (ns >= 100) score += 15;
      if (room.shelter && lowHp) score += 12;
      if (room.kind === 'workshop') score += 3;
      if (room.secret) score += cfg.secretBonus != null ? cfg.secretBonus : 40;
      score += (cfg.routeNoise || 6) * (Math.random() - 0.5); // agents are not perfectly consistent
      if (score > bestScore) { bestScore = score; best = r; }
    }
    if (!best) best = s.choices[0];
    A.chooseRoom(best.i);
    const s2 = S();
    if (s2.room.name !== lastRoomName || s2.depth !== res.depth) {
      res.depth = s2.depth;
      if (s2.room.kind === 'source') {
        inc(res.sourcesArrived, s2.sourceRoom);
        if (res.firstSourceDepth[s2.sourceRoom] == null) res.firstSourceDepth[s2.sourceRoom] = s2.depth;
      } else {
        inc(res.roomsEntered, s2.room.name);
        inc(res.weaponRooms, s2.weapon.name);
      }
      lastRoomName = s2.room.name;
    }
  }
  // Math.random inside the game context is seeded; the agent uses its own stream.
  const agentRand = require('./env.js').prng(seed ^ 0x9e3779b9);
  Math.random = agentRand; // (only this worker process)

  // ---------- room actions ----------
  function exploreRoom() {
    const s = S();
    const reserve = cfg.spReserve != null ? cfg.spReserve : 6;
    const pol = cfg.aug || {};
    if (s.retreated) return goRoutes();
    // Low HP first: camp before risky actions
    const needs = campNeeds();
    if (needs.hurt && (s.shelter || G.restRisk() <= (cfg.restRisk || 18))) { doCamp(); return; }
    // secret rooms
    if (s.room.art === 'freightharbor') {
      if (!s.harborDispatch && s.desync < 100) A.harborDispatch();
      if (!S().harborManifest && S().sp >= 4 && S().desync < 100) A.harborManifest();
    }
    if (s.room.art === 'invertedcity') {
      if (!s.cityRegister && s.sp >= 2 && s.desync < 100) A.cityRegister();
      if (!S().cityArchive && S().sp >= 4 && G.foreignEligible()) A.cityArchive();
    }
    if (G.harborAccess() && S().sp >= 4 && !S().choices.some(r => r.i === G.HARBOR_INDEX) && cfg.secretBonus !== 0) { A.openHarborRoute(); inc(res.secretRoutesOpened, 'harbor'); }
    if (G.cityAccess() && S().sp >= 2 && !S().choices.some(r => r.i === G.CITY_INDEX) && cfg.secretBonus !== 0) { A.openCityRoute(); inc(res.secretRoutesOpened, 'city'); }
    if (S().room.secret) { if (campNeeds().any) { doCamp(); if (S().mode !== 'explore') return; } return goRoutes(); }

    // room interaction
    let st = S();
    const ev = st.room.event;
    if (!st.interacted && st.desync < 100 && ev !== 'gondola_board') {
      const c = G.costs[ev] || 0;
      if (st.sp >= c && st.sp - c >= (c ? reserve : 0)) { A.interactRoom(); if (S().mode !== 'explore') return; }
    }
    st = S();
    const t = G.technicalTasks[ev];
    if (t && !st.technicalDone && st.desync < 100 && st.sp - t[2] >= reserve - 2) { A.technicalAction(); if (S().mode !== 'explore') return; }
    st = S();
    const o = G.techOptions[ev];
    if (o && !st.techUsed && st.schema >= o[1] && st.desync < 100) {
      const k = o[3];
      const use = (k === 'med' && st.hp < st.maxHp * 0.5) || (k === 'clean' && st.desync >= 40 && (pol.maxDesync == null || pol.maxDesync < 90)) ||
        (k === 'repair' && st.wi < 50) || (k === 'seal' && st.hp < st.maxHp * 0.6 && st.rations > 0) || (cfg.spendSchemaFreely && ['mask', 'salvage', 'pump'].includes(k));
      if (use) A.techAct();
    }
    st = S();
    const eo = G.eventOptions();
    if (eo.length && st.desync < 100 && st.sp >= eo[0][2]) {
      const k = st.roomVariant;
      let go = false;
      if (k === 'machine' || k === 'anomaly') go = true;
      if (k === 'cache' && st.sp - 3 >= reserve) go = true;
      if (k === 'technical' && st.sp - 4 >= reserve - 2) go = true;
      if (k === 'hazard') {
        const air = ['atmos', 'ventilation', 'condenser', 'infirmary', 'compute'].includes(st.room.art);
        const safe = st.room.art === 'generation' ? G.has('interface') : air ? G.has('lung') : G.has('anchors');
        go = safe || (cfg.hazards && st.hp > 25);
      }
      if (go) { A.actEvent(); if (S().mode !== 'explore') return; }
    }
    st = S();
    if (st.desync >= 75 && st.corruptNode && !st.corruptUsed && st.sp >= 3 && pol.embraceDesync) { A.corruptedAction(); }
    st = S();
    if (!st.searched && st.sp >= 2 && st.sp - 2 >= Math.min(reserve, 4)) { A.scavenge(); if (S().mode !== 'explore') return; }
    if (campNeeds().any) { doCamp(); if (S().mode !== 'explore') return; }
    goRoutes();
  }
  function goRoutes() { const s = S(); if (s.mode === 'explore') { s.mode = 'routes'; } }

  function sourceRoom() {
    const s = S();
    const id = s.sourceRoom;
    const pol = cfg.aug || {};
    if (!s.sourceResolved && !s.sourceSkipped) {
      if (['legacy', 'bio', 'infra', 'unknown'].includes(id)) {
        if (id === 'unknown' && pol.skipUnknown) {} else { A.resolveSource(); if (S().mode === 'loot') return; }
      } else if (id === 'pred') {
        const ok = s.hp >= s.maxHp * (cfg.bossHp || 0.85) && s.level >= (cfg.bossLevel || 4);
        if (ok) { if (campNeeds().any && campedAtDepth !== s.depth) { doCamp(); return; } A.resolveSource(); trackAfter(); return; }
      } else if (id === 'forge') {
        // fabricate patterns the policy wants
        const prefs = cfg.fabricate || [8, 7, 9];
        for (const i of prefs) {
          const st = S();
          if (st.scrap >= G.FAB_COST[i] && !st.fabricated.includes(i) && st.desync < 100) {
            const cand = { item: G.weapons[i], integrity: 100 };
            if (cfg.forceWeapon != null && cfg.loyal) break;
            if (wValue(cand.item, 100) > wValue(st.weapon, st.wi) * 1.08 || cfg.fabricateAlways) { A.fabricate(i); res.fabricated.push(i); }
          }
        }
      } else if (id === 'foreign') {
        if (G.foreignEligible()) A.resolveSource();
      } else if (id === 'final') {
        A.resolveSource();
      }
    }
    const st = S();
    if (st.sourceRoom === 'final' && st.sourceResolved && !st.ending) {
      let opts = G.endingChoices();
      const pref = cfg.endingPref || ['Unknown', 'Inheritor', 'Witness', 'Human'];
      if (!opts.length && st.installed.length && !st.finalTuned && st.schema >= 1) {
        if (st.installed.length <= 3 && st.desync >= 50 && st.desync < 60) A.finalTune(-1);
        else if (G.fullHost() && st.foreignPassage && st.desync >= 90 && st.desync < 100) A.finalTune(1);
        opts = G.endingChoices();
      }
      if (opts.length) {
        opts.sort((a, b) => pref.indexOf(a[2]) - pref.indexOf(b[2]));
        A.chooseEnding(opts[0][2]);
        const m = G.menu; if (m && m.opts && m.opts[0]) m.opts[0][2]();
        if (S().ending) { res.ending = S().ending; res.endingDepth = S().depth; return; }
      }
    }
    if (campNeeds().any && S().mode === 'explore' && campedAtDepth !== S().depth) { doCamp(); if (S().mode !== 'explore') return; }
    const s3 = S();
    if (s3.mode === 'explore' && s3.sourceRoom) {
      if (s3.sourceResolved) inc(res.sourcesResolved, s3.sourceRoom); else inc(res.sourcesSkipped, s3.sourceRoom);
      A.departSource();
    }
  }

  // ---------- main loop ----------
  let stall = 0, lastKey = '';
  while (res.steps < 40000) {
    res.steps++;
    const s = S();
    if (s.mode === 'dead') break;
    if (res.ending && cfg.stopAtEnding !== false) break;
    if (s.depth >= maxDepth && s.mode !== 'fight' && s.mode !== 'loot') break;
    switch (s.mode) {
      case 'fight': doCombat(); break;
      case 'loot': doLoot(); break;
      case 'camp': doCamp(); break;
      case 'cyber': A.cyberAct('back'); break;
      case 'routes': chooseRoute(); break;
      case 'explore':
        if (G.currentSource()) sourceRoom();
        else if (s.room.kind === 'source') goRoutes();
        else exploreRoom();
        break;
      default: throw new Error('mode ' + s.mode);
    }
    trackAfter();
    const key = JSON.stringify([S().mode, S().depth, S().hp, S().sp, S().enemy && S().enemy.hp, S().room.name, S().schema, S().scrap]);
    if (key === lastKey) { if (++stall > 50) { res.stalled = { mode: S().mode, room: S().room.name, source: S().sourceRoom }; break; } } else stall = 0;
    lastKey = key;
  }
  const s = S();
  if (fight) endFight(s.mode === 'dead' ? 'death' : 'unfinished');
  res.depth = s.depth; res.level = s.level; res.kills = s.kills; res.finalWeapon = s.weapon.name;
  res.installed = s.installed.slice(); res.desync = s.desync; res.capacity = s.capacity;
  res.records = s.records; res.clues = (s.clues || []).slice(); res.sourcesFoundTotal = s.sourcesFound;
  res.dead = s.mode === 'dead';
  return res;
}

module.exports = { runAgent };
