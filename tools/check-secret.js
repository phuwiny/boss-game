#!/usr/bin/env node
/*
 * ตรวจเหรียญลับของสเตจ 1 (js/secrets.js)
 *   node tools/check-secret.js
 * การเก็บได้จริงจากจุดเริ่มต้นทั้งด่านตรวจใน tools/check-level.js
 */
'use strict';
const assert = require('assert');
const crypto = require('crypto');
['level', 'stage-forest', 'stage-castle', 'stage-haunted', 'characters', 'world', 'switches', 'spawn', 'secrets'].forEach(function (f) {
  require('../js/' + f + '.js');
});
const CQ = globalThis.CQ, W = CQ.World, Spawn = CQ.Spawn, Secrets = CQ.Secrets, T = CQ.PHYS.T, DT = CQ.PHYS.DT;
const stage = CQ.STAGES[0];
const parse = function () { return CQ.parseLevel(stage.sections); };
const F = 196, H = 272; // คอลัมน์แรกของช่วง 6 (หอคอย) และช่วง 8 (หลุมลับ)

let n = 0;
function test(name, fn) {
  try { fn(); n++; console.log('  ✓ ' + name); }
  catch (e) { process.exitCode = 1; console.log('  ✗ ' + name + '\n    ' + e.message); }
}
/** ผู้เล่นยืนกึ่งกลางคอลัมน์ tx โดยเท้าอยู่ที่ขอบบนของแถว floor */
function standing(tx, floor) {
  const p = W.makePlayer(0, 0, CQ.CHARACTERS[0]);
  p.x = tx * T + T / 2 - p.w / 2;
  p.y = floor * T - p.h;
  p.onGround = true;
  return p;
}
const cells = function (list) { return list.map(function (c) { return c.tx + ',' + c.ty; }).sort(); };
const run = function (s, p, sec) { for (let t = 0; t < sec; t += DT) Secrets.step(s, p, DT); };

test('มี 2 จุด จุดละ 5 เหรียญ ตามตำแหน่งใน design', function () {
  const lv = parse();
  assert.deepStrictEqual(lv.errors, []);
  const zone = function (z) { return cells(lv.secrets.filter(function (c) { return c.zone === z; })); };
  const at = function (x0, list) { return cells(list.map(function (c) { return { tx: x0 + c[0], ty: c[1] }; })); };
  assert.deepStrictEqual(zone('pit'), at(H, [[12, 15], [11, 13], [15, 12], [19, 13], [18, 15]]));
  assert.deepStrictEqual(zone('sky'), at(F, [[26, 1], [33, 2], [40, 1], [42, 1], [44, 1]]));
  assert.strictEqual(lv.coins.length, 0, 'ต้องไม่ปนกับเหรียญปกติ');
});

test('เมฆ 4 ก้อน เหยียบได้จากด้านบนอย่างเดียว', function () {
  const lv = parse();
  assert.deepStrictEqual(lv.clouds.map(function (c) { return [c.tx0 - F, c.ty, c.tx1 - c.tx0 + 1]; }).sort(function (a, b) { return a[0] - b[0]; }),
    [[17, 3, 4], [25, 2, 3], [32, 3, 3], [39, 2, 6]]);
  lv.clouds.forEach(function (c) {
    assert(W.isOneWay(lv, c.tx0, c.ty));
    assert(!W.isSolid(lv, c.tx0, c.ty));
  });
});

test('ตำแหน่งเหรียญ/ไอเทมรายวันเหมือนก่อนมีเหรียญลับทุกตำแหน่ง', function () {
  const lv = CQ.parseLevel(stage.sections, { staticPlatforms: true });
  const pool = Spawn.buildPool(lv);
  const h = crypto.createHash('sha256').update(JSON.stringify(pool));
  for (let d = 0; d < 366; d++) {
    ['normal', 'timed'].forEach(function (m) {
      const seed = Spawn.modeSeed(Spawn.dailySeed(new Date(2026, 0, 1 + d)), m, stage.id);
      CQ.CHARACTERS.forEach(function (ch) {
        h.update(JSON.stringify(Spawn.pick(pool, lv.w, Spawn.makeRng(seed), { coins: Spawn.coinsFor(stage, m), items: Spawn.itemsFor(stage, ch) })));
      });
    });
  }
  assert.strictEqual(h.digest('hex'), '3c0484bba77684fdc642264fd6056569834dc5c9ce4289d6e1f94babab205d17');
  const inPool = new Set(cells(pool));
  assert.deepStrictEqual(cells(lv.secrets).filter(function (c) { return inPool.has(c); }), [], 'ห้ามทับจุดสุ่ม');
});

test('สเตจอื่นไม่มีเหรียญลับ', function () {
  CQ.STAGES.slice(1).forEach(function (st) {
    assert.strictEqual(Secrets.make(CQ.parseLevel(st.sections)), null, st.id);
  });
});

test('เหรียญในหลุมมองไม่เห็น ปรากฏเมื่อเข้าใกล้ และหายไปเมื่อออกห่าง', function () {
  const s = Secrets.make(parse());
  const c = s.coins.find(function (o) { return o.tx === H + 12; });
  assert.strictEqual(Secrets.alpha(s, c), 0);
  run(s, standing(H + 5, 14), 1);
  assert.strictEqual(Secrets.alpha(s, c), 0, 'ห่าง 7 ช่องต้องยังไม่เห็น');
  run(s, standing(H + 14, 16), 1);
  assert(Secrets.alpha(s, c) > 0.5 && Secrets.alpha(s, c) < 1, 'ใกล้ 2 ช่องต้องโปร่งแสง');
  assert.strictEqual(c.taken, false);
  run(s, standing(H + 5, 14), 1);
  assert.strictEqual(Secrets.alpha(s, c), 0);
});

test('เมฆซ่อนอยู่จนยืนบนยอดหอคอย แล้วเห็นต่อไป', function () {
  const s = Secrets.make(parse());
  const sky = s.coins.find(function (o) { return o.zone === 'sky'; });
  [[20, 14], [5, 4]].forEach(function (at) { run(s, standing(F + at[0], at[1]), 0.5); });
  const air = standing(F + 11, 2); air.onGround = false;
  run(s, air, 0.5);
  assert.strictEqual(s.skyVis, 0, 'พื้น ชั้นรอง หรือกลางอากาศ ต้องยังไม่เห็น');
  assert.strictEqual(Secrets.step(s, standing(F + 11, 2), DT).found, true);
  assert.strictEqual(Secrets.step(s, standing(F + 11, 2), DT).found, false, 'แจ้งครั้งเดียว');
  run(s, standing(F + 11, 14), 2);
  assert.strictEqual(s.skyVis, 1);
  assert.strictEqual(Secrets.alpha(s, sky), 1);
});

test('เหยียบเมฆที่ยังซ่อนอยู่ (Mew กระโดดกลางอากาศ) แล้วเมฆปรากฏ', function () {
  const s = Secrets.make(parse());
  assert.strictEqual(Secrets.step(s, standing(F + 19, 3), DT).found, true);
});

test('เก็บทีละเหรียญ นับครั้งเดียว และแจ้งเมื่อครบจุด', function () {
  const s = Secrets.make(parse());
  assert.strictEqual(s.total, 10);
  const log = [];
  s.coins.forEach(function (c) {
    const p = standing(c.tx, c.ty + 1);
    for (let i = 0; i < 2; i++) Secrets.step(s, p, DT).picked.forEach(function (e) { log.push(e.coin.zone + e.zoneDone + '/' + e.zoneTotal); });
  });
  assert.strictEqual(s.collected, 10);
  assert.strictEqual(log.length, 10);
  assert(log.indexOf('pit5/5') >= 0 && log.indexOf('sky5/5') >= 0);
  assert.strictEqual(Secrets.make(parse()).collected, 0, 'เริ่มใหม่ต้องเป็น 0');
});

console.log(process.exitCode ? 'ผลตรวจ: ไม่ผ่าน' : 'ผลตรวจ: ผ่าน ✓ (' + n + ' ข้อ)');
