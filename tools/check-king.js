#!/usr/bin/env node
/*
 * ตรวจกติกาบอสราชาฟักทอง (โล่สี ท่าโจมตี คลื่น เขตเดิน)
 *   node tools/check-king.js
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
['js/level.js', 'js/world.js', 'js/switches.js', 'js/boss.js', 'js/stage-haunted.js', 'js/pumpkin-king.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
});
const CQ = sandbox.CQ;
const PK = CQ.PumpkinKing;
const K = PK.KING;
const T = 32, DT = 1 / 120, FLOOR = 14 * T;

// Math.random ของ sandbox เป็นแบบมี seed เพื่อให้ผลซ้ำได้
const sandboxMath = vm.runInContext('Math', sandbox);
let seed = 1;
function rnd() { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }
sandboxMath.random = rnd;

let n = 0;
function t(name, fn) { seed = 1; fn(); n++; console.log('ok  ' + name); }

/** ด่านจำลองกว้าง 40 ช่อง พื้นแถว 14 บอส X คอลัมน์ 33 */
function level() {
  const rows = [];
  for (let y = 0; y < 18; y++) {
    let r = y >= 14 ? '#'.repeat(40) : '.'.repeat(40);
    if (y === 13) r = '..P' + '.'.repeat(30) + 'X' + '.'.repeat(6);
    rows.push(r);
  }
  const lv = CQ.parseLevel([rows]);
  assert.deepStrictEqual(lv.errors.length, 0, String(lv.errors));
  return lv;
}

function player(x) { return { x: x, y: FLOOR - 28, w: 20, h: 28, dead: false }; }

/** ชุดเริ่มต้น: บอส + ctx โดยผู้เล่นอยู่ซ้ายของบอสในระยะที่บอสตื่น */
function setup(px) {
  const lv = level();
  const k = PK.makeKing(lv);
  const ctx = { lv: lv, p: player(px === undefined ? k.x - 100 : px), fires: [], waves: [], minions: 0 };
  return { lv: lv, k: k, ctx: ctx, ev: [] };
}
/** บอสตื่นแล้ว และล้างเหตุการณ์ */
function awake(px) {
  const s = setup(px);
  PK.stepKing(s.k, s.ctx, DT, s.ev);
  assert.strictEqual(s.k.state, 'fight');
  s.ev.length = 0;
  return s;
}
function step(s) { PK.stepKing(s.k, s.ctx, DT, s.ev); }
function run(s, sec, each) {
  for (let i = 0; i < Math.round(sec / DT); i++) { step(s); if (each) each(i); }
}
function count(ev, type) { return ev.filter(function (e) { return e.type === type; }).length; }
function other(c) { return c === 'purple' ? 'orange' : 'purple'; }
function breakShield(s) { s.lv.sw = s.k.shield; step(s); assert.strictEqual(s.k.shield, null); }
function winds(s) { return s.ev.filter(function (e) { return e.type === 'wind'; }).map(function (e) { return e.act; }); }
/** เดินจนกว่าจะมีเหตุการณ์ type (ไม่เกิน sec วินาที) */
function until(s, type, sec) {
  const from = s.ev.length;
  for (let i = 0; i < sec / DT; i++) {
    step(s);
    if (count(s.ev.slice(from), type)) return;
  }
  assert.fail('ไม่เกิดเหตุการณ์ ' + type);
}

t('สร้างบอส', function () {
  const s = setup();
  const k = s.k;
  assert.strictEqual(k.hp, 46);
  assert.strictEqual(k.hpMax, 46);
  assert.strictEqual(k.state, 'sleep');
  assert.strictEqual(k.shield, null);
  assert.strictEqual(k.y + k.h, FLOOR);
  assert.strictEqual(k.maxX - k.minX, 192);
  assert.ok(s.lv.w * T - (k.maxX + 88) >= 4 * T);
});

t('ตื่นด้วยระยะ 5 ช่อง', function () {
  ['purple', 'orange'].forEach(function (sw) {
    const s = setup();
    s.lv.sw = sw;
    const cx = s.k.x + s.k.w / 2;
    s.ctx.p.x = cx - 5 * T - 1 - s.ctx.p.w / 2;
    step(s);
    assert.strictEqual(s.k.state, 'sleep');
    assert.strictEqual(s.ev.length, 0);
    s.ctx.p.x += 2;
    step(s);
    assert.strictEqual(s.k.state, 'fight');
    assert.strictEqual(count(s.ev, 'wake'), 1);
    assert.strictEqual(s.k.shield, other(sw));
  });
});

t('ตื่นด้วยกระสุน', function () {
  const s = setup(0);
  PK.hitKing(s.k, s.lv, 5, s.ev);
  assert.strictEqual(count(s.ev, 'wake'), 1);
  assert.strictEqual(count(s.ev, 'hit'), 0);
  assert.strictEqual(s.k.hp, 46);
  assert.strictEqual(s.k.shield, other(s.lv.sw));
});

t('โล่กันกระสุน', function () {
  const s = awake();
  PK.hitKing(s.k, s.lv, 5, s.ev);
  assert.strictEqual(count(s.ev, 'block'), 1);
  assert.strictEqual(count(s.ev, 'hit'), 0);
  assert.strictEqual(s.k.hp, 46);
});

t('โล่แตก', function () {
  const s = awake();
  const color = s.k.shield;
  s.lv.sw = color;
  step(s);
  assert.strictEqual(s.k.shield, null);
  assert.strictEqual(s.k.openT, 6);
  assert.strictEqual(s.k.stunT, 1.5);
  assert.strictEqual(count(s.ev, 'shieldBreak'), 1);
  assert.strictEqual(s.ev[0].color, color);
  step(s);
  assert.strictEqual(count(s.ev, 'shieldBreak'), 1);
});

t('ระหว่างมึน', function () {
  const s = awake();
  s.k.rest = 0;
  s.k.x = s.k.minX;
  breakShield(s);
  const x = s.k.x;
  run(s, 1.4);
  assert.strictEqual(count(s.ev, 'wind'), 0);
  assert.strictEqual(s.k.x, x);
  run(s, 0.2);
  assert.strictEqual(count(s.ev, 'wind'), 1);
});

t('สลับระหว่างโล่แตก', function () {
  const s = awake();
  breakShield(s);
  for (let i = 0; i < 5; i++) {
    s.lv.sw = other(s.lv.sw);
    const before = s.k.openT;
    run(s, 0.5);
    assert.ok(Math.abs(before - s.k.openT - 0.5) < 1e-6);
    assert.strictEqual(s.k.shield, null);
  }
});

t('โล่กลับมา', function () {
  [false, true].forEach(function (flip) {
    const s = awake();
    breakShield(s);
    if (flip) s.lv.sw = other(s.lv.sw);
    run(s, 5.9);
    assert.strictEqual(s.k.shield, null);
    run(s, 0.2);
    assert.strictEqual(count(s.ev, 'shieldUp'), 1);
    assert.strictEqual(s.k.shield, other(s.lv.sw));
    assert.strictEqual(s.ev.find(function (e) { return e.type === 'shieldUp'; }).color, s.k.shield);
  });
});

t('สลับตรงเฟรมที่โล่กลับ', function () {
  const s = awake();
  breakShield(s);
  s.k.openT = DT / 2;
  s.lv.sw = other(s.lv.sw);
  step(s);
  assert.strictEqual(s.k.shield, other(s.lv.sw));
  s.lv.sw = other(s.lv.sw);
  // สีบล็อกกลายเป็นสีเดียวกับโล่ที่เพิ่งเกิด: สเต็ปถัดไปต้องแตก
  assert.strictEqual(s.k.shield, s.lv.sw);
  const breaks = count(s.ev, 'shieldBreak');
  step(s);
  assert.strictEqual(s.k.shield, null);
  assert.strictEqual(count(s.ev, 'shieldBreak'), breaks + 1);
  let shielded = 0;
  run(s, 7, function () {
    if (!s.k.shield) return;
    shielded++;
    assert.strictEqual(s.k.shield, other(s.lv.sw));
  });
  assert.ok(shielded > 0, 'โล่ต้องกลับมาหลังครบช่วงเปิด');
});

t('หยุดที่ครึ่งพลัง', function () {
  const s = awake();
  breakShield(s);
  s.k.hp = 25;
  s.ev.length = 0;
  PK.hitKing(s.k, s.lv, 5, s.ev);
  assert.strictEqual(s.k.hp, 23);
  assert.strictEqual(count(s.ev, 'angry'), 1);
  assert.strictEqual(s.ev.find(function (e) { return e.type === 'hit'; }).dmg, 2);
  assert.strictEqual(count(s.ev, 'shieldUp'), 1);
  assert.strictEqual(s.k.shield, other(s.lv.sw));
  assert.strictEqual(s.k.openT, 0);
  assert.strictEqual(s.k.stunT, 0);
  breakShield(s);
  PK.hitKing(s.k, s.lv, 5, s.ev);
  assert.strictEqual(s.k.hp, 18);
  assert.strictEqual(count(s.ev, 'angry'), 1);
});

t('แพ้', function () {
  const s = awake();
  breakShield(s);
  s.k.hp = 25;
  PK.hitKing(s.k, s.lv, 5, s.ev);
  breakShield(s);
  s.k.hp = 3;
  s.ev.length = 0;
  PK.hitKing(s.k, s.lv, 5, s.ev);
  assert.strictEqual(s.k.hp, 0);
  assert.strictEqual(s.k.dead, true);
  assert.strictEqual(count(s.ev, 'down'), 1);
  s.ev.length = 0;
  PK.hitKing(s.k, s.lv, 5, s.ev);
  run(s, 3);
  assert.strictEqual(s.ev.length, 0);
  assert.ok(Math.abs(s.k.deadT - 3) < 1e-6);
});

t('ตายกลางอากาศแล้วร่วงถึงพื้น', function () {
  const s = awake();
  s.k.count = 2;
  s.k.rest = 0;
  until(s, 'wind', 1);
  run(s, K.WIND_SLAM + K.HOP_T / 2); // จุดสูงสุด
  assert.ok(s.k.y + s.k.h < FLOOR - 40);
  breakShield(s);
  s.k.hp = 1;
  PK.hitKing(s.k, s.lv, 5, s.ev);
  run(s, 1);
  assert.strictEqual(s.k.y + s.k.h, FLOOR);
  assert.strictEqual(s.ctx.waves.length, 0);
});

t('ไฟผี', function () {
  const s = awake();
  s.k.rest = 0;
  until(s, 'wind', 1);
  assert.strictEqual(s.k.act, 'windFire');
  run(s, 0.65);
  assert.strictEqual(s.ctx.fires.length, 0);
  run(s, 0.1);
  assert.strictEqual(s.ctx.fires.length, 3);
  assert.strictEqual(count(s.ev, 'fire'), 1);
  s.ctx.fires.forEach(function (f, i) {
    assert.strictEqual(f.kind, 'ghost');
    assert.strictEqual(f.r, 8);
    assert.strictEqual(f.life, 4.5);
    assert.strictEqual(f.t, 0);
    assert.strictEqual(f.vx, -200);
    assert.ok(Math.abs(f.vy - K.SPREAD[i] * 200) < 1e-9);
    assert.strictEqual(CQ.Boss.stepShot(f, s.lv, DT), null);
  });
});

t('ลำดับปกติ', function () {
  const s = awake();
  run(s, 25);
  const w = winds(s);
  assert.ok(w.length >= 6, String(w));
  w.forEach(function (a, i) { assert.strictEqual(a, ['windFire', 'windFire', 'windSlam'][i % 3]); });
});

/** พาบอสไปถึงช่วงโกรธโดยผ่านการยิงจริง */
function enrage() {
  const s = awake();
  s.k.count = 2;
  breakShield(s);
  s.k.hp = 24;
  PK.hitKing(s.k, s.lv, 5, s.ev);
  s.ev.length = 0;
  return s;
}

t('ลำดับตอนโกรธ', function () {
  const a = enrage();
  run(a, 25);
  const w = winds(a);
  assert.ok(w.length >= 6, String(w));
  w.forEach(function (x, i) { assert.strictEqual(x, ['windFire', 'windSlam', 'windCall'][i % 3]); });
  assert.ok(count(a.ev, 'summon') >= 1);
  const sm = a.ev.find(function (e) { return e.type === 'summon'; });
  assert.strictEqual(sm.y, FLOOR);
  assert.ok(sm.x > 0 && sm.x < a.lv.w * T);

  const b = enrage();
  b.ctx.minions = 2;
  run(b, 25);
  const w2 = winds(b);
  assert.ok(w2.length >= 6, String(w2));
  w2.forEach(function (x, i) { assert.strictEqual(x, ['windFire', 'windSlam', 'windFire'][i % 3]); });
  assert.strictEqual(count(b.ev, 'summon'), 0);
});

t('ท่าพ่น: spitT หลังปล่อยลูกไฟจริง แล้วหมดเวลาเอง', function () {
  const s = awake();
  assert.strictEqual(s.k.spitT, 0);
  s.k.rest = 0;
  until(s, 'fire', 2);
  assert.strictEqual(s.k.spitT, K.SPIT);
  run(s, K.SPIT - 2 * DT);
  assert.ok(s.k.spitT > 0);
  run(s, 3 * DT);
  assert.strictEqual(s.k.spitT, 0);
});

t('ท่าพ่น: เรียกฟักทองจริงไม่ใช่การพ่น / เรียกที่ถูกแทนด้วยไฟผีใช่', function () {
  const a = enrage();
  a.k.count = 2; // ท่าถัดไปคือ windCall
  a.k.rest = 0;
  until(a, 'summon', 2);
  assert.strictEqual(a.k.spitT, 0);
  assert.strictEqual(a.ctx.fires.length, 0);

  const b = enrage();
  b.k.count = 2;
  b.k.rest = 0;
  b.ctx.minions = K.MINIONS;
  until(b, 'fire', 2);
  assert.deepStrictEqual(winds(b), ['windFire']);
  assert.ok(b.k.spitT > 0);
});

t('ท่าพ่น: โล่แตกหรือแพ้แล้ว spitT = 0', function () {
  const s = awake();
  s.k.rest = 0;
  until(s, 'fire', 2);
  assert.ok(s.k.spitT > 0);
  breakShield(s);
  assert.strictEqual(s.k.spitT, 0);

  const d = awake();
  d.k.rest = 0;
  until(d, 'fire', 2);
  d.k.angered = true; // ข้ามด่านครึ่งพลังเพื่อให้นัดเดียวจบ
  d.k.hp = 1;
  d.k.shield = null;
  PK.hitKing(d.k, d.lv, 5, d.ev);
  assert.strictEqual(d.k.dead, true);
  assert.strictEqual(d.k.spitT, 0);
});

const TIMERS = ['spitT', 'landT', 'winceT', 'blockT', 'breakT'];

t('เวลาแสดงภาพ: เริ่มที่ 0 และหมดเองแม้ตายไปแล้ว', function () {
  const k = setup().k;
  TIMERS.forEach(function (f) { assert.strictEqual(k[f], 0, f); });
  assert.strictEqual(k.breakColor, null);
  [false, true].forEach(function (dead) {
    const s = awake();
    TIMERS.forEach(function (f) { s.k[f] = 0.2; });
    if (dead) { s.k.dead = true; s.k.shield = null; }
    run(s, 0.1);
    TIMERS.forEach(function (f) { assert.ok(Math.abs(s.k[f] - 0.1) < 1e-6, f); });
    run(s, 0.2);
    TIMERS.forEach(function (f) { assert.strictEqual(s.k[f], 0, f); });
  });
});

t('เวลาแสดงภาพ: ตั้งเฉพาะตอนเกิดเหตุการณ์', function () {
  const s = awake();
  run(s, 1);
  ['landT', 'winceT', 'blockT', 'breakT'].forEach(function (f) { assert.strictEqual(s.k[f], 0, f); });
  // ยิงโดนโล่
  PK.hitKing(s.k, s.lv, 1, s.ev);
  assert.strictEqual(s.k.blockT, K.BLOCK);
  assert.strictEqual(s.k.winceT, 0);
  // โล่แตก: จำสีเดิมไว้
  const color = s.k.shield;
  breakShield(s);
  assert.strictEqual(s.k.breakT, K.BREAK);
  assert.strictEqual(s.k.breakColor, color);
  assert.strictEqual(s.k.blockT, 0);
  // โดนยิงจริง: สะดุ้งแล้วเว้นช่วงก่อนสะดุ้งครั้งถัดไป
  PK.hitKing(s.k, s.lv, 1, s.ev);
  assert.strictEqual(s.k.winceT, K.WINCE + K.WINCE_GAP);
  run(s, K.WINCE + 0.1);
  const left = s.k.winceT;
  PK.hitKing(s.k, s.lv, 1, s.ev);
  assert.strictEqual(s.k.winceT, left);
  run(s, K.WINCE_GAP);
  PK.hitKing(s.k, s.lv, 1, s.ev);
  assert.strictEqual(s.k.winceT, K.WINCE + K.WINCE_GAP);
  // ลงพื้นจากการทุบ
  const a = awake();
  a.k.count = 2;
  a.k.rest = 0;
  until(a, 'slam', 3);
  assert.strictEqual(a.k.landT, K.LAND);
});

t('เวลาแสดงภาพไม่มีผลต่อกติกา', function () {
  /** สู้ 60 วินาทีด้วย seed เดียวกัน mess = เขียนทับตัวจับเวลาทุกสเต็ป */
  function play(mess) {
    seed = 777;
    const s = setup(), log = [];
    run(s, 60, function (i) {
      if (i % 240 === 0) s.lv.sw = other(s.lv.sw);
      if (i % 40 === 0) PK.hitKing(s.k, s.lv, 1, s.ev);
      s.ev.forEach(function (e) { log.push(i + ' ' + JSON.stringify(e)); });
      s.ev.length = 0;
      const k = s.k;
      if (i % 30 === 0) log.push([k.x, k.y, k.hp, k.act, k.actT, k.rest, k.openT, k.stunT, k.shield, k.deadT].join());
      if (mess) { TIMERS.forEach(function (f, j) { k[f] = (i * 7 + j * 3) % 11 / 10; }); k.breakColor = 'x'; }
    });
    log.push(s.k.dead, s.ctx.fires.length, s.ctx.waves.length);
    return log;
  }
  const plain = play(false);
  ['angry', 'slam', 'summon', 'block', 'shieldBreak', 'down'].forEach(function (type) {
    assert.ok(plain.some(function (l) { return String(l).indexOf('"' + type + '"') >= 0; }), 'ต้องเกิด ' + type);
  });
  assert.deepStrictEqual(play(true), plain);
});

t('พักสั้นลงตอนโกรธ', function () {
  const s = enrage();
  until(s, 'fire', 5);
  assert.strictEqual(s.k.rest, K.REST_ANGRY);
});

t('ทุบพื้น', function () {
  const s = awake();
  s.ctx.p.x = 0; // ไกลเกินเขต: จุดลงต้องถูกจำกัดไว้ในเขตจริง
  s.k.count = 2;
  s.k.rest = 0;
  until(s, 'wind', 1);
  assert.strictEqual(s.k.act, 'windSlam');
  until(s, 'slam', 3);
  assert.strictEqual(s.k.y + s.k.h, FLOOR);
  assert.strictEqual(s.k.act, 'idle');
  assert.ok(s.k.x >= s.k.minX && s.k.x <= s.k.maxX);
  assert.deepStrictEqual(s.ctx.waves.map(function (w) { return w.dir; }).join(), '-1,1');
  s.ctx.waves.forEach(function (w) { assert.strictEqual(w.y, FLOOR); assert.strictEqual(w.dist, 0); });
});

t('กระโดดสูงไม่เกิน 46 px แต่พ้นหัวผู้เล่น และลอย 0.57–0.60 วินาที', function () {
  [false, true].forEach(function (dies) { // ตายกลางอากาศก็ร่วงด้วยแรงโน้มถ่วงเดียวกัน
    const s = awake();
    s.k.count = 2;
    s.k.rest = 0;
    until(s, 'wind', 1);
    let top = 0, air = 0;
    run(s, K.WIND_SLAM + 1, function () {
      const lift = FLOOR - (s.k.y + s.k.h);
      if (s.k.act === 'air') air += DT;
      if (dies && lift > 0 && lift < top && !s.k.dead) { // เริ่มตกแล้ว
        Object.assign(s.k, { shield: null, angered: true, hp: 1 });
        PK.hitKing(s.k, s.lv, 5, s.ev);
      }
      top = Math.max(top, lift);
    });
    assert.strictEqual(s.k.dead, dies);
    assert.ok(top <= 46, 'สูง ' + top);
    assert.ok(top > s.ctx.p.h, 'ไม่พ้นหัวผู้เล่น สูง ' + top);
    assert.ok(air >= 0.57 && air <= 0.6, 'ลอย ' + air);
  });
});

t('โล่แตกกลางอากาศ', function () {
  const s = awake();
  s.k.count = 2;
  s.k.rest = 0;
  until(s, 'wind', 1);
  run(s, K.WIND_SLAM + 0.1);
  assert.strictEqual(s.k.act, 'air');
  breakShield(s);
  run(s, 1);
  assert.strictEqual(s.k.act, 'idle');
  assert.strictEqual(s.k.y + s.k.h, FLOOR);
  assert.strictEqual(s.ctx.waves.length, 0);
  assert.strictEqual(count(s.ev, 'slam'), 0);
});

t('โล่แตกยกเลิกท่าเตือน', function () {
  const s = awake();
  s.k.rest = 0;
  until(s, 'wind', 1);
  breakShield(s);
  assert.strictEqual(s.k.act, 'idle');
  run(s, 1.4);
  assert.strictEqual(s.ctx.fires.length, 0);
});

t('คลื่น', function () {
  const lv = level();
  const w = { x: 640, y: FLOOR, dir: -1, dist: 0, t: 0 };
  const box = PK.waveBox(w);
  assert.strictEqual([box.x, box.y, box.w, box.h].join(), [640 - 13, FLOOR - 22, 26, 22].join());
  let steps = 0;
  while (PK.stepWave(w, lv, DT) !== 'gone') assert.ok(++steps < 1000);
  assert.ok(Math.abs(w.dist - 13 * T) <= K.WAVE_SPEED * DT);

  const w2 = { x: 640, y: FLOOR, dir: 1, dist: 0, t: 0 };
  lv.tiles[13 * lv.w + 23] = CQ.TILE.BRICK; // ผนังที่ x = 736
  steps = 0;
  while (PK.stepWave(w2, lv, DT) !== 'gone') assert.ok(++steps < 1000);
  assert.ok(w2.x + K.WAVE_W / 2 >= 736 && w2.x + K.WAVE_W / 2 < 736 + T);
  assert.ok(w2.dist < 2 * T + 30);
});

t('คลื่นในห้องจริง: กวาดใต้แท่นส้ม ไม่ถึงแท่นม่วง และจบก่อนลูกไฟถัดไปตอนโกรธ', function () {
  const lv = CQ.parseLevel(CQ.STAGES.find(function (st) { return st.bossKind === 'king'; }).sections);
  const room = lv.rooms[lv.rooms.length - 1];
  /** ขอบซ้าย-ขวา (px) ของแท่นสีในห้องบอส */
  function platform(tile) {
    const xs = [];
    lv.tiles.forEach(function (v, i) { if (v === tile && i % lv.w >= room.tx0) xs.push(i % lv.w); });
    return { left: Math.min.apply(null, xs) * T, right: (Math.max.apply(null, xs) + 1) * T };
  }
  const orange = platform(CQ.TILE.ORANGE), purple = platform(CQ.TILE.PURPLE);
  [0, 0.5, 1].forEach(function (from) { // กระโดดจากซ้ายสุด กลาง และขวาสุดของเขต
    const k = PK.makeKing(lv), ctx = { lv: lv, p: player(orange.left), fires: [], waves: [], minions: K.MINIONS };
    const s = { lv: lv, k: k, ctx: ctx, ev: [] };
    PK.hitKing(k, lv, 1, s.ev); // ปลุก
    // โกรธและฟักทองครบ: หลังทุบพื้นเป็นไฟผี ซึ่งเป็นท่าถัดไปที่มาเร็วที่สุด
    Object.assign(k, { x: k.minX + from * (k.maxX - k.minX), angered: true, hp: K.HALF, count: 1, rest: 0 });
    until(s, 'slam', 2);
    let reach = Infinity;
    for (let first = true; ctx.waves.length; first = false) { // ลำดับเดียวกับ js/main.js: เดินบอสก่อนคลื่น
      if (!first) step(s);
      ctx.waves = ctx.waves.filter(function (w) { return PK.stepWave(w, lv, DT) !== 'gone'; });
      ctx.waves.forEach(function (w) { if (w.dir < 0) reach = Math.min(reach, PK.waveBox(w).x); });
    }
    assert.ok(reach <= orange.left, 'คลื่นหยุดก่อนพ้นแท่นส้ม ' + (reach - orange.left) + ' px');
    assert.ok(reach > purple.right, 'คลื่นถึงแท่นม่วง');
    assert.strictEqual(count(s.ev, 'fire'), 0, 'คลื่นยังอยู่ตอนลูกไฟถัดไปออก');
    until(s, 'fire', 0.1); // คลื่นหมดแล้วลูกไฟจึงออก
  });
});

t('กรอบยิงและกรอบชน', function () {
  const k = setup().k;
  const a = PK.kingBox(k), b = PK.kingTouchBox(k);
  assert.strictEqual([a.x, a.y, a.w, a.h].join(), [k.x + 6, k.y + 8, 76, 76].join());
  assert.strictEqual([b.x, b.y, b.w, b.h].join(), [k.x + 10, k.y + 16, 68, 68].join());
});

t('ผู้เล่นอยู่หลังบอส', function () {
  const s = awake();
  s.ctx.p.x = s.lv.w * T - s.ctx.p.w;
  let above = false, minGap = Infinity;
  run(s, 20, function () {
    if (s.k.y + s.k.h < s.ctx.p.y) above = true;
    minGap = Math.min(minGap, s.ctx.p.x - (s.k.x + s.k.w));
  });
  assert.ok(above, 'บอสต้องมีช่วงลอยพ้นหัวผู้เล่น');
  assert.ok(minGap >= 3 * T, 'เหลือที่หลังบอส ' + minGap);
});

t('อยู่ในเขต', function () {
  seed = 12345;
  const s = setup();
  let breaks = 0;
  run(s, 60, function (i) {
    if (i % 90 === 0) { s.ctx.p.x = rnd() * (s.lv.w * T - 20); s.ctx.minions = Math.floor(rnd() * 3); }
    if (i % 200 === 0 && rnd() < 0.7) s.lv.sw = other(s.lv.sw);
    if (i % 100 === 0 && s.k.hp > 5) PK.hitKing(s.k, s.lv, 2, s.ev);
    const k = s.k;
    assert.ok(k.x >= k.minX && k.x <= k.maxX, 'x หลุดเขต ' + k.x);
    assert.ok(k.y + k.h <= FLOOR);
    [k.x, k.y, k.vx, k.vy, k.t, k.rest, k.openT, k.stunT, k.actT, k.hp].forEach(function (v) { assert.ok(Number.isFinite(v)); });
    s.ctx.fires.forEach(function (f) { assert.ok(Number.isFinite(f.x + f.y + f.vx + f.vy)); });
  });
  assert.ok(s.ctx.fires.length > 0, 'ต้องมีลูกไฟให้ตรวจ');
  breaks = count(s.ev, 'shieldBreak');
  assert.ok(breaks >= 2 && count(s.ev, 'slam') >= 1 && count(s.ev, 'fire') >= 1);
});

console.log('ผ่านทั้งหมด ' + n + ' ข้อ');
