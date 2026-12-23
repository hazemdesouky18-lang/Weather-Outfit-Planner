// Run with:  node tests/outfit.test.js
// Checks the outfit rules for typical weather. No framework needed.
const assert = require('node:assert/strict');
const { suggest } = require('../assets/js/outfit.js');

const base = { feelsLike: 20, windKmh: 5, precipMm: 0, rainChance: 0, uv: 2, humidity: 50, kind: 'clear', isDay: true };
const has = (list, text) => list.some((item) => item.toLowerCase().includes(text.toLowerCase()));
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('PASS', name); }

test('freezing snow -> heavy coat, waterproof boots, no sunscreen', () => {
  const r = suggest({ ...base, feelsLike: -8, kind: 'snow', uv: 1 });
  assert.ok(has(r.wear, 'heavy winter coat'));
  assert.ok(has(r.wear, 'waterproof boots'));
  assert.ok(!has(r.bring, 'sunscreen'));
  assert.match(r.summary, /^Freezing and snowy/);
});

test('cold rain -> umbrella and waterproof jacket', () => {
  const r = suggest({ ...base, feelsLike: 8, kind: 'rain', precipMm: 2 });
  assert.ok(has(r.bring, 'umbrella'));
  assert.ok(has(r.wear, 'waterproof jacket'));
  assert.ok(has(r.activities, 'museum'));
});

test('warm rain -> umbrella but no waterproof jacket', () => {
  const r = suggest({ ...base, feelsLike: 26, kind: 'rain', precipMm: 1 });
  assert.ok(has(r.bring, 'umbrella'));
  assert.ok(!has(r.wear, 'waterproof jacket'));
});

test('hot sunny day with high UV -> sunscreen, sunglasses, water, early/late plans', () => {
  const r = suggest({ ...base, feelsLike: 36, uv: 9 });
  ['sunscreen', 'sunglasses', 'water bottle'].forEach((x) => assert.ok(has(r.bring, x), x));
  assert.ok(has(r.wear, 'shorts'));
  assert.ok(has(r.activities, 'early morning'));
  assert.match(r.summary, /^Hot and sunny/);
});

test('mild clear day -> walk or picnic', () => {
  const r = suggest(base);
  assert.ok(has(r.activities, 'walk'));
  assert.match(r.summary, /^Mild and sunny/);
});

test('same weather at night -> no sun gear, "clear" instead of "sunny"', () => {
  const r = suggest({ ...base, uv: 9, isDay: false });
  assert.ok(!has(r.bring, 'sunscreen') && !has(r.bring, 'sunglasses'));
  assert.match(r.summary, /clear/);
  assert.ok(has(r.activities, 'evening'));
});

test('strong wind on a cool day -> windbreaker', () => {
  const r = suggest({ ...base, feelsLike: 14, windKmh: 45, kind: 'cloudy' });
  assert.ok(has(r.wear, 'windbreaker'));
});

test('thunderstorm -> stay indoors', () => {
  const r = suggest({ ...base, kind: 'storm', precipMm: 5 });
  assert.ok(has(r.activities, 'stay indoors'));
  assert.match(r.summary, /stormy/);
});

test('rain forecast (chance >= 60%) triggers umbrella even if dry now', () => {
  const r = suggest({ ...base, kind: 'cloudy', rainChance: 70 });
  assert.ok(has(r.bring, 'umbrella'));
});

test('hot + humid -> moisture-wicking top', () => {
  const r = suggest({ ...base, feelsLike: 33, humidity: 80, kind: 'partly' });
  assert.ok(has(r.wear, 'moisture-wicking'));
});

test('missing optional data does not crash and lists never contain duplicates', () => {
  const r = suggest({ feelsLike: 10, windKmh: 0, kind: 'cloudy' });
  [r.wear, r.bring, r.activities].forEach((list) => assert.equal(list.length, new Set(list).size));
  assert.ok(r.wear.length > 0 && r.activities.length > 0);
});

test('every temperature from -30 to 50 and every sky kind gives usable advice', () => {
  const kinds = ['clear', 'partly', 'cloudy', 'fog', 'drizzle', 'rain', 'snow', 'storm'];
  for (let t = -30; t <= 50; t++) {
    for (const kind of kinds) for (const isDay of [true, false]) {
      const r = suggest({ ...base, feelsLike: t, kind, isDay, windKmh: t % 50 });
      assert.ok(r.summary && r.wear.length && r.activities.length, `t=${t} kind=${kind}`);
    }
  }
});

console.log(`\n${passed} tests passed`);
