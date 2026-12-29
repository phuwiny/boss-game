#!/usr/bin/env node
/*
 * ตรวจระบบของสเตจ 4 Haunted House (ตัวแปลงด่าน บล็อกสวิตช์ รางแนวตั้ง ฟักทอง ฯลฯ)
 *   node tools/check-haunted.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const sandbox = { console: console };
sandbox.window = sandbox;
vm.createContext(sandbox);
// เพิ่มไฟล์ที่ต้องใช้ในรายการนี้ (งานถัดไปจะต่อท้าย)
['js/level.js', 'js/stage-forest.js', 'js/stage-castle.js', 'js/world.js', 'js/switches.js', 'js/boss.js', 'js/pumpkin.js', 'js/characters.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
});
const CQ = sandbox.CQ;

let n = 0;
function t(name, fn) { fn(); n++; console.log('ok  ' + name); }
// ข้อมูลจาก vm sandbox มี prototype ของอีก realm จึงแปลงเป็น JSON ธรรมดาก่อนเทียบแบบ deep
function same(actual, expected, msg) { assert.deepStrictEqual(JSON.parse(JSON.stringify(actual)), expected, msg); }

// ── ด่านจำลอง 2 section (สูง 18 แถว) ─────────────────────────────
// A กว้าง 12: P เริ่ม, M(ม่วง) ที่ (4,13), O(ส้ม) ที่ (5,13), T สวิตช์ที่ (6,9), k ยืนบนพื้น, H ไอเทมหัวใจ, ~ ราง
const FIXTURE_A = [
  '............', //  0
  '............', //  1
  '............', //  2
  '............', //  3
  '............', //  4
  '............', //  5
  '............', //  6
  '............', //  7
  '............', //  8
  '......T.....', //  9
  '............', // 10
  '.......~~~..', // 11
  '............', // 12
  '..P.MO.k...H', // 13
  '############', // 14
  '############', // 15
  '############', // 16
  '############'  // 17
];
// B กว้าง 10 (เริ่มที่คอลัมน์ 12): รางแนวตั้ง | ที่ tx 16 แถว 6-12 (3 คอลัมน์ 15-17 ว่าง), m ไอเทมเห็ด, j ยืนบนพื้น
const FIXTURE_B = [
  '..........', //  0
  '..........', //  1
  '..........', //  2
  '..........', //  3
  '..........', //  4
  '..........', //  5
  '....|.....', //  6
  '....|.....', //  7
  '....|.....', //  8
  '....|.....', //  9
  '....|.....', // 10
  '....|.....', // 11
  '....|.....', // 12
  '.m..j.....', // 13
  '##########', // 14
  '##########', // 15
  '##########', // 16
  '##########'  // 17
];
// หมายเหตุ: ที่ (11,13) ใน A คือ H และ (13,13) ใน B คือ m

t('parse: บล็อกสวิตช์ ไอเทม ฟักทอง ราง และห้อง', function () {
  const lv = CQ.parseLevel([FIXTURE_A, FIXTURE_B]); // สอง section กว้าง 12 และ 10
  same(lv.errors, []);
  assert.strictEqual(lv.tiles[13 * lv.w + 4], CQ.TILE.PURPLE);
  assert.strictEqual(lv.tiles[13 * lv.w + 5], CQ.TILE.ORANGE);
  assert.strictEqual(lv.tiles[9 * lv.w + 6], CQ.TILE.SWITCH);
  same(lv.switches, [{ tx: 6, ty: 9 }]);
  same(lv.items.map(i => i.type).sort(), ['heart', 'mush']);
  same(lv.enemies.map(e => e.kind).sort(), ['pfire', 'phop']);
  same(lv.rooms, [{ tx0: 0, tx1: 11 }, { tx0: 12, tx1: 21 }]);
  assert.strictEqual(lv.sw, 'purple');
  assert.ok(typeof lv.swPending.add === 'function' && typeof lv.swPending.has === 'function');
  assert.strictEqual(lv.swPending.size, 0);
  same(lv.vtracks, [{ tx: 16, ty0: 6, ty1: 12 }]);
  const pl = lv.platforms.find(p => p.axis === 'y');
  same([pl.x, pl.y, pl.minY, pl.maxY, pl.w], [15 * 32, 12 * 32, 6 * 32, 12 * 32, 96]);
  same([pl.h, pl.dir, pl.speed, pl.wait, pl.waitT, pl.dx, pl.vx, pl.dy, pl.vy], [14, -1, 80, 0.5, 0, 0, 0, 0, 0]);
  assert.ok(lv.platforms.filter(p => p.axis === 'x').length >= 1);
  assert.ok(lv.platforms.filter(p => p.axis === 'x').every(p => p.dy === 0 && p.vy === 0));
});
t('parse: ตำแหน่งไอเทมและศัตรู', function () {
  const lv = CQ.parseLevel([FIXTURE_A, FIXTURE_B]);
  same(lv.items, [{ tx: 11, ty: 13, type: 'heart' }, { tx: 13, ty: 13, type: 'mush' }]);
  const k = lv.enemies.find(e => e.kind === 'phop'), j = lv.enemies.find(e => e.kind === 'pfire');
  same([k.tx, k.ty, j.tx, j.ty], [7, 13, 16, 13]);
});
t('parse staticPlatforms: รางแนวตั้งเป็นแผ่นไม้ 3 ช่องทุกแถว', function () {
  const lv = CQ.parseLevel([FIXTURE_A, FIXTURE_B], { staticPlatforms: true });
  for (let ty = 6; ty <= 12; ty++) for (let tx = 15; tx <= 17; tx++) assert.strictEqual(lv.tiles[ty * lv.w + tx], CQ.TILE.ONEWAY);
  assert.strictEqual(lv.platforms.length, 0);
});
t('parse: สเตจเดิมไม่มี error และไม่มีไอเทมวางตายตัว', function () {
  CQ.STAGES.forEach(function (s) { const lv = CQ.parseLevel(s.sections); same(lv.errors, []); assert.strictEqual(lv.items.length, 0); });
});

// ── บล็อกสวิตช์ ───────────────────────────────────────────────────
// ด่านจำลอง: พื้นแถว 14, บล็อกม่วงแถว 11 คอลัมน์ 3-5, บล็อกส้มแถว 11 คอลัมน์ 7-9, สวิตช์ที่ (2, 9)
function fixture() {
  const rows = [];
  for (let y = 0; y < 18; y++) {
    let r = '............';
    if (y === 9) r = '..T.........';
    else if (y === 11) r = '...MMM.OOO..';
    else if (y === 13) r = 'P...........';
    else if (y >= 14) r = '############';
    rows.push(r);
  }
  return CQ.parseLevel([rows]);
}
const W = CQ.World, Switches = CQ.Switches, DT = CQ.PHYS.DT;
const idle = { left: false, right: false, jump: false, jumpPressed: false };

t('switch: ม่วงทึบตอนเริ่ม ส้มโปร่ง สลับแล้วกลับกัน', function () {
  const lv = fixture();
  assert.ok(W.isSolid(lv, 4, 11)); assert.ok(!W.isSolid(lv, 8, 11)); assert.ok(W.isSolid(lv, 2, 9));
  assert.strictEqual(Switches.toggle(lv, []), 'orange');
  assert.ok(!W.isSolid(lv, 4, 11)); assert.ok(W.isSolid(lv, 8, 11));
});
t('switch: pending until clear — บล็อกที่ทับตัวยังโปร่งจนออกพ้น', function () {
  const lv = fixture(); const body = { x: 8 * 32 + 6, y: 11 * 32 - 4, w: 20, h: 28 };
  Switches.toggle(lv, [body]);
  assert.ok(!W.isSolid(lv, 8, 11)); assert.ok(W.isSolid(lv, 7, 11));
  body.x = 2 * 32; Switches.settle(lv, [body]);
  assert.ok(W.isSolid(lv, 8, 11));
});
t('switch: ยืนบนบล็อกม่วงแล้วสลับ = ตกลงมา', function () {
  const lv = fixture(); const p = W.makePlayer(4, 10, null, 5);
  for (let i = 0; i < 60; i++) W.stepPlayer(p, idle, lv, DT, []);
  assert.ok(p.onGround);
  Switches.toggle(lv, [p]);
  for (let i = 0; i < 60; i++) { W.stepPlayer(p, idle, lv, DT, []); Switches.settle(lv, [p]); }
  assert.ok(p.y + p.h > 13 * 32);
});
t('switch: โหม่งสวิตช์ได้ event bonk พร้อมพิกัด', function () {
  const lv = fixture(); const p = W.makePlayer(2, 13, null, 5); const ev = [];
  for (let i = 0; i < 60; i++) W.stepPlayer(p, { left: false, right: false, jump: true, jumpPressed: i === 2 }, lv, DT, ev);
  assert.ok(ev.some(e => e.type === 'bonk' && e.tx === 2 && e.ty === 9));
});
t('switch: setState ล้าง pending แล้วคำนวณใหม่', function () {
  const lv = fixture(); Switches.toggle(lv, [{ x: 8 * 32, y: 11 * 32, w: 20, h: 28 }]);
  Switches.setState(lv, 'purple', []); assert.strictEqual(lv.swPending.size, 0); assert.ok(W.isSolid(lv, 4, 11));
});

// ── แพลตฟอร์มแนวตั้ง ──────────────────────────────────────────────
// ด่านจำลอง: รางแนวตั้ง | ที่ tx 4 แถว 4-12 (แพลตฟอร์มกว้าง 3 ช่อง คอลัมน์ 3-5) พื้นแถว 14
function vfixture() {
  const rows = [];
  for (let y = 0; y < 18; y++) {
    let r = '..........';
    if (y >= 4 && y <= 12) r = '....|.....';
    else if (y >= 14) r = '##########';
    rows.push(r);
  }
  return CQ.parseLevel([rows]);
}
// ราง ~ แนวนอนแถว 11 คอลัมน์ 2-8 พื้นแถว 14
const HFIXTURE = (function () {
  const rows = [];
  for (let y = 0; y < 18; y++) {
    let r = '..........';
    if (y === 11) r = '..~~~~~~~.';
    else if (y >= 14) r = '##########';
    rows.push(r);
  }
  return rows;
})();
// วางผู้เล่นเหนือแพลตฟอร์มแล้วให้ตกลงมายืนบนนั้น (ไม่ขยับแพลตฟอร์ม)
function standOn(pl, lv) {
  const p = W.makePlayer(0, 0, null, 5);
  p.x = pl.x + (pl.w - p.w) / 2; p.y = pl.y - p.h - 2; p.vy = 0;
  for (let i = 0; i < 20 && p.ride !== pl; i++) W.stepPlayer(p, idle, lv, DT, []);
  assert.strictEqual(p.ride, pl, 'ผู้เล่นต้องลงมายืนบนแพลตฟอร์ม');
  return p;
}

t('vplatform: ยืนนิ่งติดไปด้วยครบรอบขึ้น-ลง', function () {
  const lv = vfixture(); const pl = lv.platforms[0]; const p = standOn(pl, lv);
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < 120 * 8; i++) {
    W.stepPlatform(pl, DT); W.stepPlayer(p, idle, lv, DT, []);
    assert.ok(Math.abs(p.y + p.h - pl.y) < 0.5, 'หลุดจากแพลตฟอร์มที่ step ' + i);
    minY = Math.min(minY, pl.y); maxY = Math.max(maxY, pl.y);
  }
  assert.strictEqual(minY, pl.minY); assert.strictEqual(maxY, pl.maxY);
});
t('vplatform: กระโดดจากแพลตฟอร์มขาขึ้นได้สูงกว่ายืนเฉย', function () {
  const lv = vfixture(); const pl = lv.platforms[0]; const p = standOn(pl, lv);
  for (let i = 0; i < 90; i++) { W.stepPlatform(pl, DT); W.stepPlayer(p, idle, lv, DT, []); }
  const y0 = p.y; let top = p.y;
  for (let i = 0; i < 80; i++) { W.stepPlatform(pl, DT); W.stepPlayer(p, { left: false, right: false, jump: true, jumpPressed: i === 0 }, lv, DT, []); top = Math.min(top, p.y); }
  assert.ok(y0 - top > 90);
});
t('vplatform: แพลตฟอร์มแนวนอนเดิมยังพาไปด้านข้าง', function () {
  const lv = CQ.parseLevel([HFIXTURE]); const pl = lv.platforms[0]; const p = standOn(pl, lv); const x0 = p.x;
  for (let i = 0; i < 120; i++) { W.stepPlatform(pl, DT); W.stepPlayer(p, idle, lv, DT, []); }
  assert.ok(p.x - x0 > 50);
});
t('vplatform: ตกลงมาจากความสูงน้อยๆ ลงบนแพลตฟอร์มขาขึ้นต้องไม่ทะลุ', function () {
  for (let h = 0; h <= 120; h += 2.5) {
    const lv = vfixture(); const pl = lv.platforms[0];
    while (pl.y > 300) W.stepPlatform(pl, DT); // เลื่อนมากลางราง ขาขึ้น
    assert.strictEqual(pl.dir, -1);
    const p = W.makePlayer(0, 0, null, 5);
    p.x = pl.x + (pl.w - p.w) / 2; p.y = pl.y - p.h - h; p.vy = 0;
    for (let i = 0; i < 120; i++) { W.stepPlatform(pl, DT); W.stepPlayer(p, idle, lv, DT, []); } // แพลตฟอร์มก่อนผู้เล่น เหมือน main.js
    assert.strictEqual(p.ride, pl, 'ทะลุแพลตฟอร์มเมื่อตกจากสูง ' + h + ' px');
  }
});

// ── ฟักทอง ────────────────────────────────────────────────────────
const Pumpkin = CQ.Pumpkin, Boss = CQ.Boss;
function pumpkinRows(floor, extra) { // floor: ข้อความแถวพื้น (แถว 14-17), extra: ฟังก์ชันแก้แถวอื่น
  const rows = [];
  for (let y = 0; y < 18; y++) rows.push(y >= 14 ? floor : '.'.repeat(floor.length));
  if (extra) extra(rows);
  return rows;
}
function setCell(rows, x, y, ch) { rows[y] = rows[y].slice(0, x) + ch + rows[y].slice(x + 1); }
// ฟักทองยิงไฟที่ช่อง 3 ผู้เล่นที่ช่อง px (ค่าเริ่ม 8); wallBetween = กำแพงสูงที่ช่อง 5
function fireFixture(o) {
  o = o || {};
  const rows = pumpkinRows('#'.repeat(30), function (r) {
    setCell(r, 3, 13, 'j'); setCell(r, 0, 13, 'P');
    if (o.wallBetween) for (let y = 9; y <= 13; y++) setCell(r, 5, y, '#');
  });
  const lv = CQ.parseLevel([rows]);
  const e = Pumpkin.makePumpkin(lv.enemies.find(x => x.kind === 'pfire'));
  const p = W.makePlayer(o.px === undefined ? 8 : o.px, 13, null, 5);
  for (let i = 0; i < 30; i++) Pumpkin.stepPumpkin(e, lv, { x: 9999, y: 0, w: p.w, h: p.h }, DT, [], []); // ลงยืนพื้นก่อน
  e.cd = 0; e.windT = 0;
  return { lv, e, p };
}

t('pumpkin: ค่าคงที่และ isPumpkin', function () {
  same(Pumpkin.PUMPKIN, { HOP: { W: 26, H: 24, SPEED: 60, JUMP_V: 430, PAUSE: 0.8 },
    FIRE: { W: 28, H: 26, RANGE: 288, WINDUP: 0.6, COOLDOWN: 2.5, HP: 3, FIRE_SPEED: 200, FIRE_R: 8, FIRE_LIFE: 4 } });
  assert.ok(Pumpkin.isPumpkin('phop') && Pumpkin.isPumpkin('pfire'));
  assert.ok(!Pumpkin.isPumpkin('slime') && !Pumpkin.isPumpkin('boar'));
  const a = Pumpkin.makePumpkin({ tx: 2, ty: 13, kind: 'phop' }), b = Pumpkin.makePumpkin({ tx: 2, ty: 13, kind: 'pfire' });
  assert.strictEqual(a.hp, 1); assert.strictEqual(b.hp, 3);
  ['kind', 'x', 'y', 'w', 'h', 'vx', 'vy', 'dir', 'onGround', 'ride', 'dead', 'deadT', 't', 'pause', 'windT', 'cd', 'flash', 'face']
    .forEach(function (k) { assert.ok(k in a && k in b, 'ขาด field ' + k); });
});
t('pumpkin: phop กระโดดเป็นจังหวะและไม่ตกขอบ', function () {
  const rows = pumpkinRows('....######....', function (r) { setCell(r, 6, 13, 'k'); setCell(r, 7, 13, 'P'); });
  const lv = CQ.parseLevel([rows]);
  const e = Pumpkin.makePumpkin(lv.enemies[0]);
  const p = { x: 9999, y: 0, w: 20, h: 28 };
  let hops = 0, prev = e.onGround, minX = Infinity, maxX = -Infinity;
  for (let i = 0; i < 120 * 10; i++) {
    Pumpkin.stepPumpkin(e, lv, p, DT, [], []);
    if (prev && !e.onGround) hops++;
    prev = e.onGround; minX = Math.min(minX, e.x); maxX = Math.max(maxX, e.x + e.w);
    assert.ok(!e.dead, 'ตายที่ step ' + i);
  }
  assert.strictEqual(e.dead, false);
  assert.ok(hops >= 3, 'กระโดด ' + hops + ' ครั้ง');
  assert.ok(minX >= 4 * 32 - 1 && maxX <= 10 * 32 + 1, 'ออกนอกพื้น ' + minX + ',' + maxX);
});
t('pumpkin: phop กลับทิศเมื่อติดกำแพง', function () {
  const rows = pumpkinRows('#'.repeat(10), function (r) { setCell(r, 6, 13, 'k'); setCell(r, 0, 13, 'P'); for (let y = 12; y <= 13; y++) setCell(r, 3, y, '#'); });
  const lv = CQ.parseLevel([rows]);
  const e = Pumpkin.makePumpkin(lv.enemies[0]);
  const p = { x: 9999, y: 0, w: 20, h: 28 };
  for (let i = 0; i < 120 * 10; i++) Pumpkin.stepPumpkin(e, lv, p, DT, [], []);
  assert.ok(e.x >= 4 * 32 - 1, 'ทะลุกำแพง x=' + e.x);
});
t('pumpkin: pfire เตือนก่อนยิง 0.6 วิ แล้วยิง 1 ลูกต่อ cooldown', function () {
  const { lv, e, p } = fireFixture(); const fires = [], ev = [];
  let windAt = -1, fireAt = -1;
  for (let i = 0; i < 120 * 6; i++) { ev.length = 0; Pumpkin.stepPumpkin(e, lv, p, DT, fires, ev);
    if (ev.some(x => x.type === 'pwind') && windAt < 0) windAt = i;
    if (ev.some(x => x.type === 'pfire') && fireAt < 0) fireAt = i; }
  assert.ok(windAt >= 0 && fireAt >= 0);
  assert.ok(Math.abs((fireAt - windAt) * DT - 0.6) < 0.02);
  assert.ok(fires.length >= 2 && fires.length <= 3); assert.strictEqual(fires[0].kind, 'ghost');
  assert.ok(Math.sign(fires[0].vx) === Math.sign(p.x - e.x));
  const f = fires[0];
  assert.strictEqual(f.r, 8); assert.strictEqual(f.life, 4); assert.strictEqual(f.t, 0);
  assert.ok(Math.abs(Math.hypot(f.vx, f.vy) - 200) < 1e-6);
  assert.ok(Math.abs(f.vy) <= 0.55 * 200 + 1e-6);
});
t('pumpkin: pfire ไม่ยิงเมื่อผู้เล่นอยู่นอกระยะ', function () {
  const { lv, e, p } = fireFixture({ px: 3 + 12 }); const fires = [], ev = [];
  for (let i = 0; i < 120 * 6; i++) Pumpkin.stepPumpkin(e, lv, p, DT, fires, ev);
  assert.strictEqual(fires.length, 0); assert.strictEqual(ev.length, 0);
});
t('pumpkin: fireball stops at wall', function () {
  const { lv, e, p } = fireFixture({ wallBetween: true }); const fires = [];
  for (let i = 0; i < 120 * 2; i++) Pumpkin.stepPumpkin(e, lv, p, DT, fires, []);
  const f = fires[0]; let res = null; for (let i = 0; i < 600 && !res; i++) res = Boss.stepShot(f, lv, DT);
  assert.strictEqual(res, 'wall');
});

// ── ตัวตรวจด่านรู้จักสวิตช์ (tools/lib/reach.js) ─────────────────────
const { reach } = require('./lib/reach.js');
const bobo = CQ.CHARACTERS.find(c => c.id === 'bobo'), mew = CQ.CHARACTERS.find(c => c.id === 'mew');
// สร้างด่าน 18 แถว กว้าง w พื้นแถว 14-17; marks = [[x, y, สัญลักษณ์ หรือข้อความหลายช่อง], ...]
function grid(w, marks) {
  const rows = [];
  for (let y = 0; y < 18; y++) rows.push((y >= 14 ? '#' : '.').repeat(w));
  marks.forEach(function (m) { put(rows, m[0], m[1], m[2]); });
  return rows;
}
function put(rows, x, y, str) { for (let i = 0; i < str.length; i++) setCell(rows, x + i, y, str[i]); }
// GATE: ขั้นบันไดสูงทีละ 2 ช่อง พื้น → ส้ม (5-7,12) → ชั้น L1 (9-11,10) เหรียญ A (10,9) → ม่วง (13-15,8) → ชั้น L2 (17-19,6) เหรียญ B (18,5)
// สวิตช์ (2,9) โหม่งได้จากพื้น, สวิตช์ (10,5) โหม่งได้จาก L1; เริ่มม่วงห้ามสลับ = ขึ้นไม่ได้เลย
const GATE = grid(20, [[0, 13, 'P'], [2, 9, 'T'], [5, 12, 'OOO'], [9, 10, '###'], [10, 9, 'o'], [10, 5, 'T'],
  [13, 8, 'MMM'], [17, 6, '###'], [18, 5, 'o']]);
// SHOOT_GATE: เริ่มบนชั้น (0-5,8) สวิตช์ลอย (14,7) เหนือพื้นสูง 6 ช่อง (โหม่งไม่ถึง) แต่ยิงถึง; ส้ม (6-8,6) → ชั้น (9-11,4) เหรียญ (10,3)
const SHOOT_GATE = grid(20, [[0, 8, '######'], [1, 7, 'P'], [14, 7, 'T'], [6, 6, 'OOO'], [9, 4, '###'], [10, 3, 'o']]);
// HIGH_LEDGE: ชั้น (7-9,9) สูง 5 ช่องจากพื้น เหรียญ (8,8) — กระโดดครั้งเดียวไม่ถึง กระโดดกลางอากาศถึง
const HIGH_LEDGE = grid(11, [[1, 13, 'P'], [7, 9, '###'], [8, 8, 'o']]);

t('reach: เหรียญหลังสวิตช์ เก็บได้เมื่อสลับได้ เก็บไม่ได้เมื่อห้ามสลับ', function () {
  const lv = CQ.parseLevel([GATE]); const tg = lv.coins.map(c => ({ tx: c.tx, ty: c.ty }));
  const r = reach(CQ, lv, bobo, tg, {});
  assert.strictEqual(r.got.size, tg.length);
  assert.ok(r.standing > 0);
  assert.strictEqual(reach(CQ, lv, bobo, tg, { toggles: false }).got.size, 0);
});
t('reach: เริ่มสถานะส้มก็ต้องสลับกลับได้', function () {
  const lv = CQ.parseLevel([GATE]); const tg = lv.coins.map(c => ({ tx: c.tx, ty: c.ty }));
  assert.strictEqual(reach(CQ, lv, bobo, tg, { sw: 'orange' }).got.size, tg.length);
  assert.strictEqual(reach(CQ, lv, bobo, tg, { sw: 'orange', toggles: false }).got.size, 1); // ได้แค่ A
});
t('reach: ยิงสวิตช์ที่โหม่งไม่ถึงนับเป็นการสลับ', function () {
  const lv = CQ.parseLevel([SHOOT_GATE]); const tg = lv.coins.map(c => ({ tx: c.tx, ty: c.ty }));
  assert.strictEqual(reach(CQ, lv, bobo, tg, {}).got.size, tg.length);
  assert.strictEqual(reach(CQ, lv, bobo, tg, { toggles: false }).got.size, 0);
});
t('reach: airJumps ทำให้ Mew ข้ามช่องที่ Bobo ข้ามไม่ได้', function () {
  const lv = CQ.parseLevel([HIGH_LEDGE]); const tg = lv.coins.map(c => ({ tx: c.tx, ty: c.ty }));
  assert.strictEqual(reach(CQ, lv, bobo, tg, { toggles: false }).got.size, 0);
  assert.strictEqual(reach(CQ, lv, mew, tg, { toggles: false, airJumps: true }).got.size, tg.length);
});
// SHOT_BLOCKED: ยืนบนชั้นแถว 8 (4-5 = '#', 6-9 = ม่วง) สวิตช์ S ฝังกำแพงซ้าย (0,7) มีบล็อกม่วง (2,7) บังแนวยิง
// สวิตช์ B (9,4) โหม่งได้ตอนกระโดดขวา แต่สลับแล้วชั้นม่วงหายและตกหนามตาย; เหรียญ (3,2) ต้องใช้ขั้นส้ม (3-4,5)
// ถ้าการยิงอ่านสถานะสวิตช์ที่ sim ก่อนหน้าทิ้งไว้ (ส้ม) จะยิงทะลุบล็อกม่วงไปโดน S = ผ่านผิด ๆ
function shotBlocked(blocker) {
  const rows = grid(14, [[4, 8, '##MMMM'], [4, 7, 'P'], [3, 5, 'OO'], [3, 2, 'o'], [9, 4, 'T'], [2, 7, blocker], [1, 13, '^'.repeat(13)]]);
  for (let y = 0; y <= 13; y++) setCell(rows, 0, y, y === 7 ? 'T' : '#');
  return CQ.parseLevel([rows], { staticPlatforms: true });
}
t('reach: ยิงสวิตช์ใช้สถานะของ node ไม่ใช่สถานะที่ sim ก่อนหน้าทิ้งไว้', function () {
  let lv = shotBlocked('M'); const tg = lv.coins.map(c => ({ tx: c.tx, ty: c.ty }));
  assert.strictEqual(reach(CQ, lv, bobo, tg, {}).got.size, 0, 'บล็อกม่วงบังแนวยิง ต้องเก็บไม่ได้');
  lv = shotBlocked('.');
  assert.strictEqual(reach(CQ, lv, bobo, tg, {}).got.size, 1, 'ไม่มีบล็อกบัง ยิงสวิตช์แล้วเก็บได้');
});
t('reach: start และ bounds', function () {
  const lv = CQ.parseLevel([GATE]); const tg = lv.coins.map(c => ({ tx: c.tx, ty: c.ty }));
  // ห้ามออกนอกคอลัมน์ 0-4 (+1) = ไปไม่ถึงบันไดส้ม
  assert.strictEqual(reach(CQ, lv, bobo, tg, { bounds: { tx0: 0, tx1: 3 } }).got.size, 0);
  // เริ่มบน L1 สถานะส้ม ห้ามสลับ = ได้ A แต่ไม่ได้ B
  const r2 = reach(CQ, lv, bobo, tg, { start: { tx: 10, ty: 9 }, sw: 'orange', toggles: false });
  assert.strictEqual(r2.got.size, 1);
  assert.strictEqual(lv.sw, 'purple', 'reach ต้องคืนสถานะสวิตช์ของด่าน');
});

// ── กติกาสเตจ fixedCoins ใน check-level.js ─────────────────────────
// แต่ละกฎแยกฟังก์ชัน จึงทดสอบด้วยด่านจำลองเล็ก ๆ ได้ (BFS ของด่านใหญ่ช้า)
const CL = require('./check-level.js');
function collector() {
  const o = { fails: [], warns: [], logs: [] };
  o.fail = m => o.fails.push(m); o.warn = m => o.warns.push(m); o.log = m => o.logs.push(m);
  return o;
}
const parseFixed = sections => { const lv = CL.CQ.parseLevel(sections, { staticPlatforms: true }); same(lv.errors, []); return lv; };
const clBobo = CL.CQ.CHARACTERS.find(c => c.id === 'bobo'), clMew = CL.CQ.CHARACTERS.find(c => c.id === 'mew');
// สอง section กว้าง 8: ห้อง 0 = P, หัวใจ, เหรียญ (5,13); ห้อง 1 = เช็กพอยต์ (8,13), เหรียญ (11,13)
function rooms2(edit0, edit1) {
  const r0 = grid(8, [[1, 13, 'PH'], [5, 13, 'o']]);
  const r1 = grid(8, [[0, 13, 'C'], [3, 13, 'o']]);
  if (edit0) edit0(r0);
  if (edit1) edit1(r1);
  return [r0, r1];
}

t('fixedCoins: ต้องมีเหรียญ 40 และไอเทม heart×3 + mush×1', function () {
  // ห้อง 0: เหรียญแถว 10-11 อย่างละ 10, ห้อง 1 เหมือนกัน = 40
  const ok = () => [grid(10, [[1, 13, 'PH'], [0, 10, 'o'.repeat(10)], [0, 11, 'o'.repeat(10)]]),
    grid(10, [[0, 13, 'CHHm'], [0, 10, 'o'.repeat(10)], [0, 11, 'o'.repeat(10)]])];
  let o = collector(); CL.fixedCounts(parseFixed(ok()), 'ทดสอบ', o); same(o.fails, []);
  let secs = ok(); setCell(secs[0], 0, 10, '.');
  o = collector(); CL.fixedCounts(parseFixed(secs), 'ทดสอบ', o);
  assert.ok(o.fails.length === 1 && o.fails[0].indexOf('39') >= 0, o.fails.join('\n'));
  secs = ok(); setCell(secs[0], 2, 13, 'm');
  o = collector(); CL.fixedCounts(parseFixed(secs), 'ทดสอบ', o);
  assert.ok(o.fails.length === 1 && o.fails[0].indexOf('ไอเทม') >= 0, o.fails.join('\n'));
});
t('fixedCoins กฎ 4: ใต้สวิตช์ หัวราง เช็กพอยต์/จุดเริ่มทับบล็อกสี', function () {
  let o = collector(); CL.fixedLayout(parseFixed(rooms2(r => { setCell(r, 4, 9, 'T'); for (let y = 6; y <= 9; y++) setCell(r, 6, y, '|'); })), 'ทดสอบ', o);
  same(o.fails, []);
  o = collector(); CL.fixedLayout(parseFixed(rooms2(r => { setCell(r, 4, 9, 'T'); setCell(r, 4, 10, '#'); })), 'ทดสอบ', o);
  assert.ok(o.fails.length === 1 && o.fails[0].indexOf('สวิตช์') >= 0 && o.fails[0].indexOf('(4, 9)') >= 0, o.fails.join('\n'));
  ['#', 'M', 'O', 'T'].forEach(function (c) {
    o = collector(); CL.fixedLayout(parseFixed(rooms2(r => { for (let y = 6; y <= 9; y++) setCell(r, 4, y, '|'); setCell(r, 5, 5, c); })), 'ทดสอบ', o);
    assert.ok(o.fails.some(m => m.indexOf('ราง') >= 0 && m.indexOf('(5, 5)') >= 0), c + ': ' + o.fails.join('\n'));
  });
  // แนวราง 3 ช่องทุกแถว (ไม่ใช่แค่เหนือหัวราง) รวมแถวล่างสุด: ห้ามมีของทึบ บล็อกสี หรือหนาม
  // (หนามต้องวางบนพื้นทึบ จึงเติม # ใต้หนามที่แถว 10 ซึ่งอยู่นอกแนวราง)
  [['#', 3, 7], ['M', 5, 8], ['O', 4, 6], ['^', 3, 9], ['^', 5, 9]].forEach(function (c) {
    o = collector(); CL.fixedLayout(parseFixed(rooms2(r => {
      for (let y = 6; y <= 9; y++) setCell(r, 4, y, '|');
      setCell(r, c[1], c[2], c[0]); if (c[0] === '^') setCell(r, c[1], c[2] + 1, '#');
    })), 'ทดสอบ', o);
    const at = '(' + c[1] + ', ' + c[2] + ')';
    assert.ok(o.fails.length === 1 && o.fails[0].indexOf('ราง') >= 0 && o.fails[0].indexOf(at) >= 0, c.join() + ': ' + o.fails.join('\n'));
  });
  // ใต้แถวล่างสุดของราง (พื้นที่แพลตฟอร์มลงไปจอด) ไม่ใช่แนวราง = ไม่ fail
  o = collector(); CL.fixedLayout(parseFixed(rooms2(r => { for (let y = 6; y <= 9; y++) setCell(r, 4, y, '|'); put(r, 3, 10, '###'); })), 'ทดสอบ', o);
  same(o.fails, []);
  // สวิตช์ที่ใต้ว่างผ่าน แม้โหม่งไม่ถึง (ยิงได้) — ข้อความบอกว่า "โหม่งหรือยิง"
  o = collector(); CL.fixedLayout(parseFixed(rooms2(r => { setCell(r, 4, 9, 'T'); setCell(r, 4, 10, '#'); })), 'ทดสอบ', o);
  assert.ok(o.fails[0].indexOf('โหม่งหรือยิง') >= 0, o.fails.join('\n'));
  o = collector(); CL.fixedLayout(parseFixed(rooms2(null, r => { setCell(r, 0, 13, '.'); setCell(r, 0, 12, 'C'); setCell(r, 0, 13, 'O'); })), 'ทดสอบ', o);
  assert.ok(o.fails.length === 1 && o.fails[0].indexOf('เช็กพอยต์') >= 0 && o.fails[0].indexOf('(8, 12)') >= 0, o.fails.join('\n'));
  o = collector(); CL.fixedLayout(parseFixed(rooms2(r => { setCell(r, 1, 13, '.'); setCell(r, 1, 12, 'P'); setCell(r, 1, 13, 'M'); })), 'ทดสอบ', o);
  assert.ok(o.fails.length === 1 && o.fails[0].indexOf('จุดเริ่มต้น') >= 0, o.fails.join('\n'));
});
t('fixedCoins กฎ 1/3: ด่านถูกต้องผ่าน, ห้องที่ไม่มีเช็กพอยต์ = fail', function () {
  let o = collector(); CL.fixedReach(parseFixed(rooms2()), 'ทดสอบ', [clBobo], o); same(o.fails, []);
  o = collector(); CL.fixedReach(parseFixed(rooms2(null, r => setCell(r, 0, 13, '.'))), 'ทดสอบ', [clBobo], o);
  assert.ok(o.fails.some(m => m.indexOf('ห้อง 1') >= 0 && m.indexOf('เช็กพอยต์') >= 0), o.fails.join('\n'));
});
t('fixedCoins กฎ 3: เหรียญที่ต้องใช้บล็อกม่วงในห้องที่ไม่มีสวิตช์ = เข้าไม่ถึงจากเช็กพอยต์สถานะส้ม', function () {
  // ห้อง 1: บล็อกม่วง (13-15,12) เหรียญ (14,8) เหนือบล็อก — กระโดดจากพื้นไม่ถึง
  const o = collector();
  CL.fixedReach(parseFixed(rooms2(null, r => { put(r, 5, 12, 'MMM'); setCell(r, 6, 8, 'o'); })), 'ทดสอบ', [clBobo], o);
  const bad = o.fails.filter(m => m.indexOf('(14, 8)') >= 0);
  assert.ok(bad.length === 1 && bad[0].indexOf('ห้อง 1') >= 0 && bad[0].indexOf('ส้ม') >= 0, o.fails.join('\n'));
});
t('fixedCoins กฎ 1: เหรียญที่ไปไม่ถึงจากจุดเริ่ม = fail', function () {
  const o = collector();
  CL.fixedReach(parseFixed(rooms2(r => { put(r, 4, 9, '###'); setCell(r, 5, 8, 'o'); })), 'ทดสอบ', [clBobo], o);
  assert.ok(o.fails.some(m => m.indexOf('จากจุดเริ่ม') >= 0 && m.indexOf('(5, 8)') >= 0), o.fails.join('\n'));
});
t('fixedCoins กฎ 5 + checkFixed: เตือนทางลัด Mew (ไม่ fail) และเรียกครบทุกกฎ', function () {
  const o = collector(); CL.checkFixed(parseFixed([HIGH_LEDGE]), 'ทดสอบ', [clBobo, clMew], o);
  assert.ok(o.fails.some(m => m.indexOf('มีเหรียญ 1 เหรียญ') >= 0), o.fails.join('\n'));
  assert.ok(o.fails.some(m => m.indexOf('ไอเทม') >= 0 && m.indexOf('(8, 8)') < 0), o.fails.join('\n'));
  assert.ok(o.fails.some(m => m.indexOf('(8, 8)') >= 0), o.fails.join('\n')); // กฎ 1: Bobo เก็บไม่ได้
  same(o.warns, ['  ⚠ ทางลัด Mew: เหรียญ (8, 8) ห้อง 0 (ม่วง, ส้ม)']);
  const o2 = collector(); CL.mewShortcuts(parseFixed([grid(6, [[1, 13, 'P'], [4, 13, 'o']])]), o2);
  same(o2.fails, []); same(o2.warns, []); // Bobo ก็เก็บได้ = ไม่เตือน
});
t('fixedCoins กฎ 5: ไม่เลือก Mew = ข้ามกฎ 5 (ไม่จำลอง Mew) และบอกในผล', function () {
  const o = collector(); CL.checkFixed(parseFixed([HIGH_LEDGE]), 'ทดสอบ', [clBobo], o);
  same(o.warns, []);
  assert.ok(o.logs.some(m => m.indexOf('ข้ามกฎ 5') >= 0), o.logs.join('\n'));
  const lv = parseFixed([HIGH_LEDGE]);
  same(CL.planShortcuts(lv, 'ทดสอบ', [clBobo]).map(j => j.kind), ['log']);
  same(CL.planShortcuts(lv, 'ทดสอบ', [clBobo, clMew]).map(j => j.kind), ['shortcut']);
});
t('แผนงาน: กฎ 1/3 ครบทุก (ตัวละคร × ห้อง × สี) เรียงเหมือนที่พิมพ์ และงานมีน้ำหนักให้แจกงานหนักก่อน', function () {
  const lv = parseFixed(rooms2());
  const jobs = CL.planFixedReach(lv, 'ทดสอบ', [clBobo, clMew]);
  same(jobs.map(j => [j.kind, j.charId, j.room, j.sw].join(':')), [
    'fixed1:bobo::', 'fixed1:mew::',
    'fixed3:bobo:0:purple', 'fixed3:mew:0:purple',
    'fixed3:bobo:1:purple', 'fixed3:mew:1:purple', 'fixed3:bobo:1:orange', 'fixed3:mew:1:orange'
  ]);
  assert.ok(jobs.every(j => j.weight > 0));
  const bad = CL.planFixedReach(parseFixed(rooms2(null, r => setCell(r, 0, 13, '.'))), 'ทดสอบ', [clBobo]);
  assert.ok(bad.some(j => j.kind === 'fail' && j.weight === 0 && j.msg.indexOf('ห้อง 1') >= 0));
});
t('reach stopWhenAll: หยุดเมื่อเก็บครบ ได้ got เท่ากับรันจนหมด; เก็บไม่ครบ = รันจนหมดเหมือนเดิม', function () {
  const lv = parseFixed(rooms2()); const tgAll = lv.coins.concat(lv.items).map(c => ({ tx: c.tx, ty: c.ty }));
  const full = reach(CQ, lv, bobo, tgAll, {}), early = reach(CQ, lv, bobo, tgAll, { stopWhenAll: true });
  assert.strictEqual(full.early, false); assert.strictEqual(early.early, true);
  same([...early.got].sort(), [...full.got].sort()); assert.strictEqual(early.got.size, tgAll.length);
  assert.ok(early.standing <= full.standing);
  // เป้าหมายที่ไปไม่ถึง (ฝังในพื้น) ทำให้ไม่ครบ → ไม่หยุดก่อน ผลต้องเหมือนไม่ใช้ตัวเลือก
  const tgBad = tgAll.concat([{ tx: 3, ty: 15 }]);
  const a = reach(CQ, lv, bobo, tgBad, {}), b = reach(CQ, lv, bobo, tgBad, { stopWhenAll: true });
  assert.strictEqual(b.early, false); same([...b.got].sort(), [...a.got].sort()); assert.strictEqual(b.standing, a.standing);
  const none = reach(CQ, lv, bobo, [], { stopWhenAll: true });
  assert.strictEqual(none.early, true); assert.strictEqual(none.standing, 0);
});
t('worker: รับงาน คืนเหตุการณ์ที่พิมพ์; งานผิดชนิดคืน error (ไม่ค้าง)', function () {
  // รันในโปรเซสลูกเพื่อให้เทสต์ยังเป็นแบบ sync (worker ตอบกลับแบบ async)
  const script = `
    const { Worker } = require('worker_threads');
    const w = new Worker(${JSON.stringify(path.join(__dirname, 'lib', 'check-worker.js'))});
    const ask = job => new Promise((res, rej) => { w.once('message', res); w.once('error', rej); w.postMessage({ stageId: 'haunted', job }); });
    (async () => {
      const out = [await ask({ kind: 'log', msg: 'สวัสดี' }), await ask({ kind: 'fail', msg: 'พัง' }), await ask({ kind: 'ไม่มีชนิดนี้' })];
      await w.terminate();
      console.log(JSON.stringify(out));
    })();`;
  const r = require('child_process').spawnSync(process.execPath, ['-e', script], { encoding: 'utf8', timeout: 60000 });
  assert.strictEqual(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  same(out[0].events, [['log', 'สวัสดี']]);
  same(out[1].events, [['fail', 'พัง']]);
  assert.ok(typeof out[2].error === 'string' && out[2].error.indexOf('ไม่รู้จักชนิดงาน') >= 0, JSON.stringify(out[2]));
});
// LEDGE_FLOAT: ห้อง 0 (กว้าง 3) มีแค่จุดเริ่มและกำแพงขวา (คอลัมน์ 2) ไม่มีเหรียญ
// ห้อง 1 (เริ่มคอลัมน์ 3): เช็กพอยต์บนหิ้ง (3-4, แถว 9-13); คอลัมน์ 5 โล่งถึงฟ้า แล้วคอลัมน์ 6-11 มีเพดานทึบแถว 0-7
// เหลืออุโมงค์สูง 1 ช่องที่แถว 8 พอดีระดับหิ้ง; พื้นใต้ช่องว่างเป็นหนามทั้งแถว; เหรียญ (13, 8) อยู่ปลายอุโมงค์
// กระโดดทุกแบบจะลอยสูงกว่าอุโมงค์แล้วชนผนังเพดาน (หรือปล่อยปุ่มแล้วตกหนาม) — Mew ต้อง "เดินตกขอบพร้อมกดกระโดดค้าง"
// ลอยตรงเข้าอุโมงค์; Bobo เดินตกขอบ = ตกหนาม; BFS เดิมไม่เคยลองท่านี้ จึงไม่เห็นทางลัด (และเดิมตรวจจากจุดเริ่มเท่านั้น)
// block = บล็อกที่วางขวางอุโมงค์ที่ (8, 8) ของห้อง 1 (= คอลัมน์ 11) เช่น 'M' = ปิดเฉพาะสถานะม่วง
function ledgeFloat(block) {
  const r0 = grid(3, [[1, 13, 'P']]);
  for (let y = 0; y <= 13; y++) setCell(r0, 2, y, '#');
  const r1 = grid(12, [[0, 8, 'C'], [2, 13, '^'.repeat(10)], [10, 8, 'o']]);
  for (let y = 9; y <= 13; y++) put(r1, 0, y, '##');
  for (let y = 0; y <= 7; y++) put(r1, 3, y, '######');
  if (block) setCell(r1, 8, 8, block);
  return parseFixed([r0, r1]);
}
t('fixedCoins กฎ 5: ตรวจทีละห้องจากเช็กพอยต์ ทั้งสองสี และลองเดินตกขอบพร้อมลอย', function () {
  const lv = ledgeFloat(); const tg = [{ tx: 13, ty: 8 }];
  const cp = { tx: 3, ty: 8 }, room = lv.rooms[1];
  // ท่าเดิม (กระโดด/กระโดดกลางอากาศ) ไปไม่ถึง ต้องใช้ท่าเดินตกขอบพร้อมลอย
  assert.strictEqual(reach(CQ, lv, mew, tg, { start: cp, toggles: false, airJumps: true, bounds: room }).got.size, 0);
  assert.strictEqual(reach(CQ, lv, mew, tg, { start: cp, toggles: false, airJumps: true, ledgeFloat: true, bounds: room }).got.size, 1);
  assert.strictEqual(reach(CQ, lv, bobo, tg, { start: cp, toggles: false, ledgeFloat: true, bounds: room }).got.size, 0);
  const o = collector(); CL.mewShortcuts(lv, o);
  same(o.fails, []);
  same(o.warns, ['  ⚠ ทางลัด Mew: เหรียญ (13, 8) ห้อง 1 (ม่วง, ส้ม)']);
  // บล็อกม่วงขวางอุโมงค์: สถานะม่วงลอยผ่านไม่ได้ สถานะส้มบล็อกโปร่ง = เตือนเฉพาะสีส้ม (ต้องตรวจทั้งสองสีจริง)
  const o2 = collector(); CL.mewShortcuts(ledgeFloat('M'), o2);
  same(o2.fails, []);
  same(o2.warns, ['  ⚠ ทางลัด Mew: เหรียญ (13, 8) ห้อง 1 (ส้ม)']);
});

// ── บอสในกติกา fixedCoins + สเตจ 4 จริง (ห้อง 7) ───────────────────
// ใช้ CL.CQ ซึ่ง tools/check-level.js โหลด js/stage-haunted.js ไว้แล้ว
const haunted = CL.CQ.STAGES.find(s => s.id === 'haunted');
const hauntedLevel = () => CL.CQ.parseLevel(haunted.sections, { staticPlatforms: true });
const ROOM7 = 248;
const GALLERY_END = 35; // คอลัมน์ในห้อง 6 ที่ปลายระเบียง (หลังประตูส้ม) เริ่ม

t('สเตจ 4: 288 ช่อง 7 ห้อง เหรียญ 40 ไอเทมเดิม และบอสในห้อง 7', function () {
  const lv = hauntedLevel();
  same(lv.errors, []);
  assert.strictEqual(lv.w, 288);
  assert.strictEqual(lv.rooms.length, 7);
  same(lv.rooms[6], { tx0: ROOM7, tx1: 287 });
  assert.strictEqual(lv.coins.length, 40);
  same(lv.items.map(i => i.type).sort(), ['heart', 'heart', 'heart', 'mush']);
  same([lv.boss.tx, lv.boss.ty], [ROOM7 + 33, 13]);
  same([haunted.boss, haunted.bossKind, haunted.bossCoins, haunted.recordVer], [true, 'king', 5, { normal: 'v3', timed: 'v2' }]);
});
t('bossTargets: จุดเหรียญจากบอส tx-8..tx+2, ty-1..ty; ด่านไม่มีบอสได้รายการว่าง', function () {
  const tg = CL.bossTargets({ boss: { tx: 20, ty: 13 } });
  assert.strictEqual(tg.length, 22);
  const cells = new Set(tg.map(c => c.tx + ',' + c.ty));
  assert.strictEqual(cells.size, 22);
  ['12,12', '22,12', '12,13', '22,13'].forEach(c => assert.ok(cells.has(c), c));
  assert.ok(tg.every(c => c.what === 'จุดเหรียญจากบอส'));
  same(CL.bossTargets(parseFixed(rooms2())), []);
});
t('fixedCoins กฎ 1/3: จุดเหรียญจากบอสที่เข้าไม่ถึง = fail', function () {
  // ห้อง 1 (เริ่มคอลัมน์ 8): บอสที่ (20, 13) ผนังทึบคอลัมน์ 17 ปิดจุดเหรียญฝั่งขวา
  const lv = parseFixed([rooms2()[0], grid(16, [[0, 13, 'C'], [12, 13, 'X']])]);
  for (let y = 0; y <= 13; y++) lv.tiles[y * lv.w + 17] = CL.CQ.TILE.BRICK;
  const o = collector(); CL.fixedReach(lv, 'ทดสอบ', [clBobo], o);
  ['จากจุดเริ่ม', 'ห้อง 1 จากเช็กพอยต์ (ม่วง)', 'ห้อง 1 จากเช็กพอยต์ (ส้ม)'].forEach(function (where) {
    assert.ok(o.fails.some(m => m.indexOf(where) >= 0 && m.indexOf('จุดเหรียญจากบอส ช่อง (22, 13)') >= 0), where + '\n' + o.fails.join('\n'));
  });
});

t('สเตจ 4: ห้อง 1–6 ยกเว้นธงหน้าห้องบอสตรงกับ commit 9fe65bb', function () {
  const src = require('child_process').execFileSync('git', ['show', '9fe65bb:js/stage-haunted.js'], { cwd: ROOT, encoding: 'utf8' });
  const old = { CQ: { STAGES: [] } };
  old.window = old;
  vm.runInNewContext(src, old);
  const before = old.CQ.STAGES[0].sections;
  assert.strictEqual(before.length, 6);
  before[5][13] = before[5][13].slice(0, -3) + "C..";
  same(haunted.sections.slice(0, 6), JSON.parse(JSON.stringify(before)));
});
// จุดแถว 9 เหนือกลางแท่น: กระโดดจากพื้นไม่ถึง ต้องขึ้นแท่นก่อน (แถว 10 กระโดดจากพื้นทะลุตำแหน่งแท่นถึง จึงจับไม่ได้ว่าแท่นหาย)
function boboPlatforms(removePlatforms) {
  const lv = hauntedLevel(), room = lv.rooms[6];
  if (removePlatforms) {
    [[6, CL.CQ.TILE.PURPLE], [14, CL.CQ.TILE.ORANGE]].forEach(function (p) {
      for (let tx = ROOM7 + p[0]; tx < ROOM7 + p[0] + 3; tx++) {
        assert.strictEqual(lv.tiles[11 * lv.w + tx], p[1], 'ต้องมีแท่นที่คอลัมน์ ' + tx);
        lv.tiles[11 * lv.w + tx] = CL.CQ.TILE.EMPTY;
      }
    });
  }
  const cp = lv.checkpoints.find(c => c.tx === ROOM7 - 3);
  assert.ok(cp && cp.ty === 13 && !lv.checkpoints.some(c => c.tx >= ROOM7));
  const tg = [{ tx: ROOM7 + 7, ty: 9 }, { tx: ROOM7 + 15, ty: 9 }];
  return ['purple', 'orange'].map(function (sw) {
    return reach(CL.CQ, lv, clBobo, tg, { start: cp, sw: sw, bounds: { tx0: cp.tx, tx1: room.tx1 } }).got.size;
  });
}
t('สเตจ 4 ห้อง 7: Bobo ขึ้นแท่นทั้งสองได้จากเช็กพอยต์ทั้งสองสี', function () {
  same(boboPlatforms(false), [2, 2]);
});
t('สเตจ 4 ห้อง 7: ถ้าไม่มีแท่น Bobo ไปไม่ถึงทั้งสองจุด (เทสต์จับแท่นหายได้จริง)', function () {
  same(boboPlatforms(true), [0, 0]);
});
// ทางลัดย้อนกลับ: Mew จากเช็กพอยต์หน้าห้อง 7 ไปเก็บ 2 เหรียญปลายระเบียงห้อง 6
// เริ่มสีม่วงอย่างเดียวพอ เพราะสลับสวิตช์ในห้องได้ BFS จึงครอบคลุมสีส้มด้วย (จำลอง Mew รอบละราว 1 นาที)
function mewBackdoor(removeWall) {
  const lv = hauntedLevel(), room7 = lv.rooms[6];
  const tg = lv.coins.filter(c => c.tx >= lv.rooms[5].tx0 + GALLERY_END && c.tx <= lv.rooms[5].tx1 && c.ty < 5).map(c => ({ tx: c.tx, ty: c.ty }));
  assert.strictEqual(tg.length, 2);
  if (removeWall) {
    for (let ty = 2; ty <= 9; ty++) {
      assert.strictEqual(lv.tiles[ty * lv.w + ROOM7], CL.CQ.TILE.BRICK, 'ต้องมีผนังที่แถว ' + ty);
      lv.tiles[ty * lv.w + ROOM7] = CL.CQ.TILE.EMPTY;
    }
  }
  const cp = lv.checkpoints.find(c => c.tx === ROOM7 - 3);
  return reach(CL.CQ, lv, clMew, tg, { start: cp, airJumps: true, ledgeFloat: true, bounds: { tx0: 239, tx1: 266 } }).got.size;
}
t('สเตจ 4 ห้อง 7: Mew เก็บเหรียญปลายห้อง 6 จากด้านหลังไม่ได้', function () {
  assert.strictEqual(mewBackdoor(false), 0);
});
t('สเตจ 4 ห้อง 7: ถ้าไม่มีผนังคอลัมน์ 248 Mew เก็บได้ 2 เหรียญ (เทสต์จับทางลัดได้จริง)', function () {
  assert.strictEqual(mewBackdoor(true), 2);
});

console.log('\nผ่านทั้งหมด ' + n + ' ข้อ');
