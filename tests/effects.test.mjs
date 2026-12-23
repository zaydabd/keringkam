import test from 'node:test';
import assert from 'node:assert/strict';
import { FLOOD, levelAt, wayTo } from '../src/lib/three/scene/flood/settings.js';
import { RestylePass, STYLES } from '../src/lib/three/scene/post/restyle.js';
import {
  FLOOD_SET,
  STYLE_SET,
  WATER_COLOURS,
  changedEffects,
  effectChanged,
  mergeEffects,
  normaliseEffects,
  resetEffect,
  withEffect,
} from '../src/lib/three/scene/settings/effects.js';
import { THEMES, switchesLive } from '../src/lib/three/scene/themes/index.js';

test('saved effects are read within their ranges, and what is missing or odd is as designed', () => {
  const designed = normaliseEffects();
  assert.deepEqual(normaliseEffects(null), designed);
  const read = normaliseEffects({
    flood: { height: 99, fish: 'many', crocodile: 0, colour: 'toString' },
    styles: { oil: { size: -5 }, gone: { size: 1 } },
  });
  assert.equal(read.flood.height, FLOOD_SET.height.max);
  assert.equal(read.flood.fish, FLOOD_SET.fish.start);
  assert.equal(read.flood.crocodile, true);
  assert.ok(read.flood.colour in WATER_COLOURS);
  assert.equal(read.styles.oil.size, STYLE_SET.oil.size.min);
  assert.deepEqual(Object.keys(read.styles), Object.keys(STYLE_SET));
});

test('one change touches its own part only, is all that is saved, and resets', () => {
  const designed = normaliseEffects();
  const lead = withEffect(designed, 'glass', 'lead', 2);
  const both = withEffect(lead, 'flood', 'colour', 'bandung');
  assert.equal(designed.styles.glass.lead, STYLE_SET.glass.lead.start);
  assert.ok(effectChanged(both, 'glass') && effectChanged(both, 'flood'));
  assert.ok(!effectChanged(both, 'oil') && !effectChanged(both, 'paint'));
  const saved = changedEffects(both);
  assert.deepEqual(saved.flood, { colour: 'bandung' });
  assert.deepEqual(saved.styles, { glass: { lead: 2 } });
  assert.deepEqual(normaliseEffects(JSON.parse(JSON.stringify(saved))), both);
  assert.deepEqual(resetEffect(resetEffect(both, 'flood'), 'glass'), designed);
});

test('an imported file changes what it names and keeps the rest', () => {
  const mine = withEffect(normaliseEffects(), 'flood', 'waves', 2);
  const merged = mergeEffects(mine, { flood: { murk: 2 }, styles: { oil: { relief: 2 } } });
  assert.equal(merged.flood.waves, 2);
  assert.equal(merged.flood.murk, 2);
  assert.equal(merged.styles.oil.relief, 2);
  assert.deepEqual(merged.styles.glass, mine.styles.glass);
});

test('every slider of a style reaches its shader', (t) => {
  assert.deepEqual(Object.keys(STYLE_SET).sort(), [...STYLES].sort());
  for (const name of STYLES) {
    const pass = new RestylePass(name);
    t.after(() => pass.dispose());
    pass.setPixelRatio(1);
    pass.setSize(1200, 800);
    const read = () =>
      JSON.stringify(
        Object.values(pass.materials).map((m) =>
          Object.entries(m.uniforms).map(([k, u]) => [k, u.value?.isTexture ? null : u.value]),
        ),
      );
    const designed = normaliseEffects().styles[name];
    pass.set(designed);
    const before = read();
    for (const [key, { min, max, start }] of Object.entries(STYLE_SET[name])) {
      pass.set({ ...designed, [key]: start === max ? min : max });
      assert.notEqual(read(), before, `${name}: ${key} changes nothing`);
    }
    pass.set(designed);
    assert.equal(read(), before, `${name} does not come back`);
  }
});

test('only the blank clay look still needs the page to load again', () => {
  for (const from of Object.keys(THEMES))
    for (const to of Object.keys(THEMES))
      assert.equal(switchesLive(from, to), from !== 'clay' && to !== 'clay', `${from} to ${to}`);
});

test('the water height slider runs from a wet floor to the top of the way in', () => {
  assert.equal(FLOOD_SET.height.max, FLOOD.way.at(-1)[1]);
  assert.equal(wayTo(FLOOD_SET.height.max), 1);
  for (const y of [FLOOD_SET.height.min, 0.6, 1.4]) assert.ok(Math.abs(levelAt(wayTo(y)) - y) < 0.01, `${y}`);
});
