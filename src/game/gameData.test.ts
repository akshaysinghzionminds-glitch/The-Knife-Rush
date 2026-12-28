import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHEST_DEFS,
  KNIFE_TYPES,
  PITY_LIMITS,
  SKINS,
  defaultPity,
  getEffectiveChestOdds,
  normalizePity,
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

  // Legendary+ hard pity at 14 prior misses (15th open)
  const legRes = rollChestDrop(0, { epic: 5, legendary: PITY_LIMITS.legendary - 1, mythic: 14, totalOpens: 14 }, () => 0.0);
  assert.equal(legRes.pityTriggered, 'legendary');
  assert.ok(legRes.rarity >= 3);
  assert.equal(legRes.nextPity.legendary, 0);
  assert.equal(legRes.nextPity.epic, 0);

  // Mythic soft pity boosts Mythic chance starting at 30
  const baseMythic = getEffectiveChestOdds(0, defaultPity())[4];
  const softMythic = getEffectiveChestOdds(0, { epic: 2, legendary: 10, mythic: PITY_LIMITS.mythicSoftStart + 2, totalOpens: 32 })[4];
  assert.ok(softMythic > baseMythic, `Expected soft pity mythic ${softMythic} > base ${baseMythic}`);

  // Mythic hard pity at 39 prior misses (40th open)
  const mytRes = rollChestDrop(0, { epic: 5, legendary: 14, mythic: PITY_LIMITS.mythic - 1, totalOpens: 39 }, () => 0.0);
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
