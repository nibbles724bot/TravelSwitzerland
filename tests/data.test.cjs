// 執行：node --test tests/data.test.cjs
const test = require("node:test"), assert = require("node:assert");
globalThis.window = globalThis;
require("../js/photos.js"); require("../js/data.js"); require("../js/en.js");
const { days, bases, routes, bookings, profile } = TRIP;

test("14 天、13 晚，住宿天數與每天的住宿地一致", () => {
  assert.equal(days.length, 14);
  assert.equal(bases.reduce((s, b) => s + b.nights, 0), 13);
  for (const b of bases) for (let i = 0; i < b.nights; i++) assert.equal(days[b.from - 1 + i].base, b.name);
  assert.equal(days[13].base, null);
});
test("景點照片、座標、時間順序都正確", () => {
  const ids = new Set();
  days.forEach((d, i) => {
    assert.ok(PHOTOS[d.hero], `第 ${i + 1} 天主圖`);
    let last = "";
    for (const p of d.items.filter((x) => x.type === "place")) {
      assert.ok(PHOTOS[p.photo], p.name);
      assert.ok(!ids.has(p.id)); ids.add(p.id);
      assert.ok(p.lat > 45.8 && p.lat < 47.9 && p.lng > 5.9 && p.lng < 10.6, p.name);
      assert.ok(p.at > last, p.name); last = p.at;
    }
    assert.ok(routes[i + 1].length > 1);
  });
});
test("訂票連到的天數存在，剖面依時間遞增", () => {
  for (const b of bookings) if (b.day) assert.ok(days[b.day - 1]);
  for (let i = 1; i < profile.length; i++) assert.ok(profile[i][0] > profile[i - 1][0]);
});
test("英文版與中文版逐項對應，且沒有殘留中文", () => {
  const E = TRIP_EN;
  assert.equal(E.days.length, 14);
  days.forEach((d, i) => {
    assert.equal(E.days[i].items.length, d.items.length, `第 ${i + 1} 天`);
    for (const k of ["title", "lead", "food", "rain", "high"]) assert.ok(E.days[i][k], `${i + 1} ${k}`);
    E.days[i].items.forEach((x) => { assert.equal(x.length, 4); assert.ok(x.every(Boolean)); });
  });
  for (const k of ["bases", "bookings", "weather", "packing", "sources"]) assert.equal(E[k].length, TRIP[k].length, k);
  E.packing.forEach((p, i) => assert.equal(p[1].length, TRIP.packing[i][1].length));
  assert.equal(E.peaks.length, profile.filter((p) => p[2]).length);
  assert.doesNotMatch(JSON.stringify(E), /[\u3000-\u9fff\uff00-\uffef]/);
});
