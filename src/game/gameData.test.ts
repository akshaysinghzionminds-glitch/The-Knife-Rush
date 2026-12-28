import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHEST_DEFS,
  ENEMY_SKINS,
  KNIFE_TYPES,
  PITY_LIMITS,
  SKINS,
  computeChestPullOdds,
  defaultPity,
  evaluateAutoRepair,
  formatOneInOdds,
  getEffectiveChestOdds,
  normalizePity,
  pickEnemySkin,
  rollChestDrop,
} from './gameData';

test('includes 50 new skins (68 total) with unique names and valid metadata', () => {
  assert.equal(SKINS.length, 68);
  assert.equal(KNIFE_TYPES.length, 5);
  const names = new Set<string>();
  const counts = [0, 0, 0, 0, 0];
  for (const s of SKINS) {
    assert.ok(!names.has(s.name), `Duplicate skin name: ${s.name}`);
    names.add(s.name);
    assert.ok(s.rarity >= 0 && s.rarity <= 4);
    assert.ok(s.color.startsWith('#'));
    assert.ok(s.secondary.startsWith('#'));
    assert.ok(s.accent.startsWith('#'));
    counts[s.rarity] += 1;
  }
  for (let r = 0; r < 5; r++) {
    assert.ok(counts[r] >= 8, `Expected at least 8 skins in rarity ${r}, got ${counts[r]}`);
  }
  assert.equal(SKINS[12].name, 'Poison');
  assert.equal(SKINS[12].fx, 'venom');
  assert.equal(SKINS[47].name, 'Rainbow Fade');
  assert.equal(SKINS[47].pattern, 'fade');
});

test('every chest tier has exact odds summing to 100%', () => {
  assert.equal(CHEST_DEFS.length, 5);
  for (const chest of CHEST_DEFS) {
    const baseSum = chest.knifeOdds.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(baseSum - 100) < 0.001, `${chest.name} base odds sum=${baseSum}`);
    const eff = getEffectiveChestOdds(chest.rarity, defaultPity());
    const effSum = eff.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(effSum - 100) < 0.001, `${chest.name} effective odds sum=${effSum}`);
  }
});

test('hard and soft pity guarantee Epic+, Legendary+, and Mythic drops and reset counters', () => {
  // Epic+ hard pity at 5 prior misses (6th open)
  const epicOdds = getEffectiveChestOdds(0, { epic: PITY_LIMITS.epic - 1, legendary: 5, mythic: 5, totalOpens: 5 });
  assert.equal(epicOdds[0], 0);
  assert.equal(epicOdds[1], 0);
  const epicRes = rollChestDrop(0, { epic: PITY_LIMITS.epic - 1, legendary: 5, mythic: 5, totalOpens: 5 }, () => 0.0);
  assert.equal(epicRes.pityTriggered, 'epic');
  assert.ok(epicRes.rarity >= 2);
  assert.equal(epicRes.nextPity.epic, 0);

  // Legendary+ hard pity at PITY_LIMITS.legendary - 1 prior misses
  const legRes = rollChestDrop(0, { epic: PITY_LIMITS.epic - 1, legendary: PITY_LIMITS.legendary - 1, mythic: PITY_LIMITS.legendary - 1, totalOpens: PITY_LIMITS.legendary - 1 }, () => 0.0);
  assert.equal(legRes.pityTriggered, 'legendary');
  assert.ok(legRes.rarity >= 3);
  assert.equal(legRes.nextPity.legendary, 0);
  assert.equal(legRes.nextPity.epic, 0);

  // Mythic soft pity boosts Mythic chance starting at PITY_LIMITS.mythicSoftStart
  const baseMythic = getEffectiveChestOdds(0, defaultPity())[4];
  const softMythic = getEffectiveChestOdds(0, { epic: 2, legendary: 10, mythic: PITY_LIMITS.mythicSoftStart + 2, totalOpens: PITY_LIMITS.mythicSoftStart + 2 })[4];
  assert.ok(softMythic > baseMythic, `Expected soft pity mythic ${softMythic} > base ${baseMythic}`);

  // Mythic hard pity at PITY_LIMITS.mythic - 1 prior misses
  const mytRes = rollChestDrop(0, { epic: PITY_LIMITS.epic - 1, legendary: PITY_LIMITS.legendary - 1, mythic: PITY_LIMITS.mythic - 1, totalOpens: PITY_LIMITS.mythic - 1 }, () => 0.0);
  assert.equal(mytRes.pityTriggered, 'mythic');
  assert.equal(mytRes.rarity, 4);
  assert.equal(mytRes.effectiveOdds[4], 100);
  assert.equal(mytRes.nextPity.mythic, 0);
  assert.equal(mytRes.nextPity.legendary, 0);
  assert.equal(mytRes.nextPity.epic, 0);
});

test('normalizePity clamps corrupt values cleanly', () => {
  const n = normalizePity({ epic: -3, legendary: 999, mythic: '12', totalOpens: NaN });
  assert.equal(n.epic, 0);
  assert.equal(n.legendary, PITY_LIMITS.legendary);
  assert.equal(n.mythic, 12);
  assert.equal(n.totalOpens, 0);
});

test('enemy skins are unique and tier-matched to wave & armor', () => {
  assert.ok(ENEMY_SKINS.length >= 12);
  const names = new Set(ENEMY_SKINS.map((e) => e.name));
  assert.equal(names.size, ENEMY_SKINS.length);
  assert.equal(pickEnemySkin(1, false, 0).tier, 'light');
  assert.equal(pickEnemySkin(1, true, 0).tier, 'heavy');
  const elitePool = new Set([0, 1, 2, 3, 4, 5].map((seed) => pickEnemySkin(5, true, seed).tier));
  assert.ok(elitePool.has('elite'));
});

test('formats 1-in-X odds and computes exact item chances accurately', () => {
  assert.equal(formatOneInOdds(68), '1 in 1.5');
  assert.equal(formatOneInOdds(33.33), '1 in 3');
  assert.equal(formatOneInOdds(50), '1 in 2');
  assert.equal(formatOneInOdds(0.5), '1 in 200');
  assert.equal(formatOneInOdds(100), '1 in 1');
  assert.equal(formatOneInOdds(0), '—');

  const pull = computeChestPullOdds([68, 22, 7.5, 2, 0.5], 4, 5, 16);
  assert.equal(pull.rarityPct, 0.5);
  assert.equal(pull.oneInRarity, '1 in 200');
  assert.equal(pull.oneInExactItem, '1 in 16,000');
});

test('evaluateAutoRepair handles affordable, partial, and full states', () => {
  const full = evaluateAutoRepair(500, 100, 100, 0, () => 0);
  assert.equal(full.shouldRepairArmor, false);
  assert.equal(full.shouldRepairTurrets, false);

  const broke = evaluateAutoRepair(50, 0, 100, 100, (m) => m);
  assert.equal(broke.shouldRepairArmor, false);
  assert.equal(broke.shouldRepairTurrets, false);
  assert.equal(broke.canAffordAll, false);

  const rich = evaluateAutoRepair(5000, 0, 100, 100, (m) => m);
  assert.equal(rich.shouldRepairArmor, true);
  assert.equal(rich.shouldRepairTurrets, true);
  assert.equal(rich.canAffordAll, true);
});
