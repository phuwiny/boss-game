#!/usr/bin/env node
/*
 * ตรวจด่าน Coin Quest (ทุกสเตจ)
 *   node tools/check-level.js
 *
 * 1) ตรวจรูปแบบข้อมูลด่าน (ความกว้างแถว, สัญลักษณ์, ตำแหน่งศัตรู/เช็กพอยต์/บอส/หินหล่น, สเตจที่ห้ามมีเหว)
 * 2) จำลองการเล่นด้วยฟิสิกส์จริงของเกม (BFS จากจุดเริ่มต้น เดิน/กระโดดทุกรูปแบบ ไม่ใช้ไอเทม) ทีละตัวละคร
 *    เพื่อยืนยันว่า "ทุกจุด" ที่ระบบสุ่มอาจวางเหรียญ/ไอเทม (spawn pool) เก็บได้จริงด้วยทุกตัวละคร
 *    - ไม่กดกระโดดกลางอากาศ (ไม่ใช้กระโดด 2 ชั้น) และปิดการกันตาย จึงเป็นการตรวจแบบระมัดระวัง
 *    - กดกระโดดค้างได้ ตัวละครที่ลอยตัวได้จึงใช้การลอยในบางเส้นทาง
 *    เหรียญลับ (js/secrets.js) ก็ต้องเก็บได้จริงด้วยทุกตัวละครเช่นกัน
 * 3) ลองสุ่มวางแบบรายวันล่วงหน้า 1 ปี ทั้งโหมดปกติและโหมดจับเวลา เพื่อยืนยันว่าทุกวันได้เหรียญและไอเทมครบ ไม่ซ้อนกัน
 *    หมายเหตุ: รางแพลตฟอร์มเคลื่อนที่ถูกจำลองเป็นแผ่นไม้นิ่งตลอดแนวราง และไม่คิดศัตรู บอส และหินหล่น
 *    Boss Stage ตรวจเพิ่มว่าจุดที่เหรียญจากบอสอาจตกลงมา (เขตที่บอสเดิน) เก็บได้ทุกจุด
 *    BFS อยู่ใน tools/lib/reach.js (รู้จักบล็อกสวิตช์ม่วง/ส้ม: โหม่ง/ยิงสวิตช์ได้)
 * 4) สเตจ fixedCoins (วางเหรียญ/ไอเทมตายตัว ไม่สุ่ม): ตรวจจำนวน, การเข้าถึงจากจุดเริ่มและจากเช็กพอยต์ของแต่ละห้อง
 *    ทั้งสองสถานะสวิตช์, ตำแหน่งสวิตช์/รางแนวตั้ง/เช็กพอยต์ และเตือนเหรียญที่เป็นทางลัดของ Mew
 *
 * ตรวจเฉพาะบางสเตจ/ตัวละครได้ เช่น  node tools/check-level.js forest mew aclaire
 *
 * รันงานจำลองหลายตัวพร้อมกัน (worker_threads) ค่าเริ่ม = จำนวนแกน CPU ผลที่พิมพ์เรียงเหมือนรันทีละงาน
 *   --jobs=N (หรือ CQ_CHECK_JOBS=N) กำหนดจำนวน worker, --serial = รันทีละงานในโปรเซสเดียว
 * กฎ 5 (เตือนทางลัด Mew) จำลองเฉพาะเมื่อเลือก Mew (ไม่ระบุตัวละครเลย = รวม Mew) — เช่น `haunted bobo` ข้ามกฎ 5
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const os = require('os');
const { reach } = require('./lib/reach.js');

const ROOT = path.resolve(__dirname, '..');
const sandbox = { console: console };
sandbox.window = sandbox;
vm.createContext(sandbox);
['js/level.js', 'js/stage-forest.js', 'js/stage-castle.js', 'js/stage-haunted.js', 'js/world.js', 'js/switches.js', 'js/pumpkin.js', 'js/characters.js', 'js/spawn.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
});

const CQ = sandbox.CQ;
const W = CQ.World;
const P = CQ.PHYS;
const Spawn = CQ.Spawn;
const T = P.T;
const ENEMY_NAME = { slime: 'สไลม์', boar: 'หมูป่า', phop: 'ฟักทองกระโดด', pfire: 'ฟักทองยิงไฟ' };

let failed = false;
function fail(msg) { failed = true; console.log('  ✗ ' + msg); }
const OUT = { fail: fail, warn: function (msg) { console.log(msg); }, log: function (msg) { console.log(msg); } };

const rawArgs = require.main === module ? process.argv.slice(2) : []; // ถูก require (เทสต์) = ไม่อ่าน argv
let jobsOption = process.env.CQ_CHECK_JOBS ? parseInt(process.env.CQ_CHECK_JOBS, 10) : 0;
const args = rawArgs.filter(function (a) {
  const m = /^--jobs=(\d+)$/.exec(a);
  if (m) { jobsOption = parseInt(m[1], 10); return false; }
  if (a === '--serial') { jobsOption = 1; return false; }
  return true;
});
const isStage = function (a) { return CQ.STAGES.some(function (s) { return s.id === a; }); };
const isChar = function (a) { return CQ.CHARACTERS.some(function (c) { return c.id === a; }); };
args.forEach(function (a) {
  if (!isStage(a) && !isChar(a)) {
    fail('ไม่รู้จัก "' + a + '" (สเตจ: ' + CQ.STAGES.map(function (s) { return s.id; }).join(', ') +
      ' | ตัวละคร: ' + CQ.CHARACTERS.map(function (c) { return c.id; }).join(', ') + ')');
  }
});
const wantStages = args.filter(isStage);
const wantChars = args.filter(isChar);
const stages = CQ.STAGES.filter(function (s) { return !wantStages.length || wantStages.indexOf(s.id) >= 0; });
const chars = CQ.CHARACTERS.filter(function (c) { return !wantChars.length || wantChars.indexOf(c.id) >= 0; });


const stageLabel = function (stage) { return 'สเตจ ' + stage.no + ' ' + stage.name; };

/**
 * ส่วนเบาของสเตจ (โครงสร้างด่าน) พิมพ์ผ่าน out แล้วคืนรายการงานจำลองหนัก ๆ ที่แยกรันได้
 *   คืน { lv, jobs, after } — jobs = descriptor ที่ส่งเข้า runJob() ได้ (serialize ข้าม worker ได้),
 *   after(out) = ส่วนท้ายที่เหลือ (ทดลองสุ่มรายวัน) รันหลังงานจำลองทั้งหมดของสเตจ
 */
function stagePrep(stage, out) {
  const label = stageLabel(stage);
  const fail = out.fail;
  out.log('── ' + label + ' ──');
  const ctx = stageContext(stage.id);
  const lv = ctx.lv;
  const spikes = lv.tiles.filter(function (t) { return t === CQ.TILE.SPIKE; }).length;
  out.log('ด่านขนาด ' + lv.w + ' x ' + lv.h + ' ช่อง (' + lv.w * T + ' px) | หนาม ' + spikes + ' ช่อง | ศัตรู ' +
    Object.keys(ENEMY_NAME).map(function (k) {
      return ENEMY_NAME[k] + ' ' + lv.enemies.filter(function (e) { return e.kind === k; }).length;
    }).join(', ') + ' | เช็กพอยต์ ' + lv.checkpoints.length);
  lv.errors.forEach(function (e) { fail(label + ': ' + e); });

  const onFloor = function (e, what) {
    if (!W.isSolid(lv, e.tx, e.ty + 1) && !W.isOneWay(lv, e.tx, e.ty + 1)) fail(what + ' ที่ (' + e.tx + ', ' + e.ty + ') ไม่ได้อยู่บนพื้น');
  };
  lv.enemies.forEach(function (e) { onFloor(e, ENEMY_NAME[e.kind]); });
  lv.checkpoints.forEach(function (c) { onFloor(c, 'เช็กพอยต์'); });
  onFloor(lv.start, 'จุดเริ่มต้น');
  if (stage.boss && !lv.boss) fail(label + ' เป็น Boss Stage แต่ไม่มีบอส X');
  if (lv.boss) {
    onFloor(lv.boss, 'บอส');
    for (let tx = lv.boss.tx - 8; tx <= lv.boss.tx + 2; tx++) {
      for (let ty = lv.boss.ty - 2; ty <= lv.boss.ty; ty++) {
        if (W.tileAt(lv, tx, ty) !== CQ.TILE.EMPTY) fail('เขตบอสต้องโล่ง แต่มีของที่ (' + tx + ', ' + ty + ')');
      }
      if (!W.isSolid(lv, tx, lv.boss.ty + 1)) fail('เขตบอสต้องเป็นพื้นเรียบ แต่คอลัมน์ ' + tx + ' ไม่มีพื้น');
    }
  }
  lv.rocks.forEach(function (r) {
    if (!W.isSolid(lv, r.tx, r.ty - 1)) fail('จุดหินหล่นที่ (' + r.tx + ', ' + r.ty + ') ต้องอยู่ใต้เพดาน');
  });

  if (stage.noPits) {
    const pits = [];
    for (let tx = 0; tx < lv.w; tx++) if (!W.isSolid(lv, tx, lv.h - 1)) pits.push(tx);
    if (pits.length) fail(label + ' ต้องไม่มีเหว แต่แถวล่างสุดว่างที่คอลัมน์ ' + pits.slice(0, 10).join(', ') + (pits.length > 10 ? ' ...' : ''));
  }

  if (stage.fixedCoins) {
    // วางเหรียญ/ไอเทมตายตัวทั้งหมด ไม่มีการสุ่มรายวัน
    out.log('เหรียญตายตัว ' + lv.coins.length + ' | ไอเทม ' + lv.items.map(function (it) { return it.type; }).join(', ') +
      ' | สวิตช์ ' + lv.switches.length + ' | ห้อง ' + lv.rooms.length + ' | เป้าหมาย: เก็บครบทุกเหรียญ');
    fixedCounts(lv, label, out);
    fixedLayout(lv, label, out);
    return { lv: lv, jobs: planFixedReach(lv, label, chars).concat(planShortcuts(lv, label, chars)), after: function () {} };
  }

  const pool = ctx.pool;
  const items = Spawn.itemsFor(stage);
  const nNormal = Spawn.coinsFor(stage, 'normal'), nTimed = Spawn.coinsFor(stage, 'timed');
  const bossCoins = stage.bossCoins || 0;
  const totalCoins = lv.coins.length + nNormal + bossCoins;
  out.log('จุดที่สุ่มวางได้: ' + pool.length + ' จุด | เหรียญในฉาก ' + totalCoins + ' (ตายตัว ' + lv.coins.length +
    (bossCoins ? ', จากบอส ' + bossCoins : '') + ') | ไอเทม ' + items.join(', ') + (stage.hp ? ' | พลังชีวิต ' + stage.hp : '') + ' | เป้าหมาย: เก็บครบทุกเหรียญ');
  if (pool.length < (nNormal + items.length) * 2) fail('จุดที่สุ่มวางได้น้อยเกินไป');
  if (pool.length < (nTimed + items.length) * 2) fail('จุดที่สุ่มวางได้น้อยเกินไปสำหรับโหมดจับเวลา');

  const jobs = chars.map(function (ch) { return { kind: 'pool', charId: ch.id, weight: lv.w * 3 }; });
  return { lv: lv, jobs: jobs, after: function (o) { checkDaily(lv, pool, stage, o); } };
}

/** เป้าหมายที่ต้องเข้าถึงได้: เหรียญตายตัว + ทุกจุดใน spawn pool (+ จุดที่เหรียญจากบอสอาจตก) */
function poolTargets(lv, pool) {
  return lv.coins.map(function (c) { return { tx: c.tx, ty: c.ty, what: 'เหรียญตายตัว' }; })
    .concat(lv.secrets.map(function (c) { return { tx: c.tx, ty: c.ty, what: 'เหรียญลับ' }; }))
    .concat(pool.map(function (s) { return { tx: s.tx, ty: s.ty, what: 'จุดสุ่ม' }; }))
    .concat(bossTargets(lv));
}

/** จุดที่เหรียญจากบอสอาจตกลงมา (เขตที่บอสเดิน) ใช้ร่วมกันโดย Boss Stage และสเตจ fixedCoins ที่มีบอส */
function bossTargets(lv) {
  const out = [];
  if (!lv.boss) return out;
  for (let tx = lv.boss.tx - 8; tx <= lv.boss.tx + 2; tx++) {
    for (let ty = lv.boss.ty - 1; ty <= lv.boss.ty; ty++) out.push({ tx: tx, ty: ty, what: 'จุดเหรียญจากบอส' });
  }
  return out;
}

// ── BFS (tools/lib/reach.js) ─────────────────────────────────────
/**
 * BFS ด้วยฟิสิกส์ของตัวละคร ch คืนรายการเป้าหมายที่เก็บไม่ได้
 * out = { fail, log } (ค่าเริ่ม: ตัวพิมพ์ของสคริปต์นี้), opts ส่งต่อให้ reach()
 */
function checkReach(lv, ch, targets, label, opts, out) {
  out = out || OUT;
  const t0 = Date.now();
  const r = reach(CQ, lv, ch, targets, Object.assign({ stopWhenAll: true }, opts));
  const tag = '[' + label + ' / ' + ch.name + '] ';
  out.log(tag + 'จำลองการเล่น: ' + r.standing + ' ตำแหน่งยืน' + (r.early ? ' (หยุดเมื่อเก็บครบ)' : '') + ', ' + ((Date.now() - t0) / 1000).toFixed(1) + ' วินาที');
  const missed = [];
  targets.forEach(function (t, i) {
    if (r.got.has(i)) return;
    missed.push(t);
    if (missed.length <= 30) out.fail(tag + t.what + ' ช่อง (' + t.tx + ', ' + t.ty + ') เก็บไม่ได้');
  });
  if (missed.length > 30) out.fail(tag + '...และอีก ' + (missed.length - 30) + ' จุด');
  out.log(tag + 'เข้าถึงได้ ' + (targets.length - missed.length) + ' / ' + targets.length + ' จุด');
  return missed;
}

// ── สเตจที่วางเหรียญ/ไอเทมตายตัว (stage.fixedCoins) ─────────────────
const FIXED_COINS = 40;
const FIXED_ITEMS = { heart: 3, mush: 1 };
const SW_NAME = { purple: 'ม่วง', orange: 'ส้ม' };

/**
 * กติกาสเตจ fixedCoins (ใช้ทั้งตอนตรวจสเตจจริงและในเทสต์ tools/check-haunted.js)
 *   จำนวนเหรียญ/ไอเทม, กฎ 1 (เข้าถึงจากจุดเริ่ม), กฎ 3 (แต่ละห้องเข้าถึงจากเช็กพอยต์ทั้งสองสถานะ),
 *   กฎ 4 (ตำแหน่งสวิตช์/ราง/เช็กพอยต์), กฎ 5 (เตือนทางลัดของ Mew)
 *   ด่านที่มีบอส กฎ 1 และกฎ 3 รวมจุดเหรียญจากบอสด้วย
 * out = { fail, warn, log }
 */
function checkFixed(lv, label, chars, out) {
  out = out || OUT;
  fixedCounts(lv, label, out);
  fixedLayout(lv, label, out);
  fixedReach(lv, label, chars, out);
  planShortcuts(lv, label, chars).forEach(function (job) { runJob(job, { lv: lv, label: label }, out); });
}

const inRoom = function (room) { return function (t) { return t.tx >= room.tx0 && t.tx <= room.tx1; }; };

/** จำนวนเหรียญ (40) และไอเทม (heart×3 + mush×1) */
function fixedCounts(lv, label, out) {
  if (lv.coins.length !== FIXED_COINS) out.fail(label + ': มีเหรียญ ' + lv.coins.length + ' เหรียญ (ต้องมี ' + FIXED_COINS + ')');
  const count = {};
  lv.items.forEach(function (it) { count[it.type] = (count[it.type] || 0) + 1; });
  const okItems = Object.keys(count).concat(Object.keys(FIXED_ITEMS)).every(function (k) { return (count[k] || 0) === (FIXED_ITEMS[k] || 0); });
  if (!okItems) {
    out.fail(label + ': ไอเทมต้องเป็น heart×3 + mush×1 แต่มี ' +
      Object.keys(count).map(function (k) { return k + '×' + count[k]; }).join(' + '));
  }
}

/** กฎ 4: ใต้สวิตช์ต้องว่าง, แนวรางแนวตั้งต้องว่าง, เช็กพอยต์/จุดเริ่มไม่ทับ/ไม่ยืนบนบล็อกสี */
function fixedLayout(lv, label, out) {
  const TILE = CQ.TILE;
  const isColor = function (t) { return t === TILE.PURPLE || t === TILE.ORANGE; };
  // สวิตช์ "โหม่งหรือยิงได้": ตรวจแค่ว่าใต้สวิตช์เป็นช่องว่าง (ไม่บังคับว่าต้องโหม่งถึง —
  // สวิตช์บางตัว เช่น ห้อง 4 ตั้งใจให้ยิงอย่างเดียว; การเข้าถึงจริงตรวจด้วย BFS ในกฎ 1/3)
  lv.switches.forEach(function (s) {
    if (W.tileAt(lv, s.tx, s.ty + 1) !== TILE.EMPTY) {
      out.fail(label + ': ใต้สวิตช์ที่ (' + s.tx + ', ' + s.ty + ') ต้องเป็นช่องว่าง (สวิตช์ต้องโหม่งหรือยิงได้)');
    }
  });
  // รางแนวตั้ง (spec 6.3): แพลตฟอร์มกว้าง 3 ช่องวิ่งตั้งแต่แถวบนสุดถึงแถวล่างสุดของราง
  // ทุกแถวตลอดแนว (คอลัมน์ tx-1..tx+1, แถว ty0-1 ถึง ty1) ห้ามมีของทึบ บล็อกม่วง/ส้ม หรือหนาม
  // แถว ty0-1 = ช่องที่ผู้เล่นยืนอยู่ตอนแพลตฟอร์มขึ้นถึงปลายบน — กันหนาม/เพดานบีบผู้เล่น
  lv.vtracks.forEach(function (vt) {
    for (let ty = vt.ty0 - 1; ty <= vt.ty1; ty++) {
      for (let tx = vt.tx - 1; tx <= vt.tx + 1; tx++) {
        const t = W.tileAt(lv, tx, ty);
        if (W.isSolid(lv, tx, ty) || t === TILE.SPIKE || isColor(t)) {
          out.fail(label + ': แนวรางแนวตั้ง (' + vt.tx + ', ' + vt.ty0 + '-' + vt.ty1 + ') ช่อง (' + tx + ', ' + ty + ') ต้องว่าง (แพลตฟอร์มวิ่งผ่าน/ผู้เล่นยืนบนแพลตฟอร์ม)');
        }
      }
    }
  });
  const notOnColor = function (c, what) {
    if (isColor(W.tileAt(lv, c.tx, c.ty)) || isColor(W.tileAt(lv, c.tx, c.ty + 1))) {
      out.fail(label + ': ' + what + 'ที่ (' + c.tx + ', ' + c.ty + ') ทับ/ยืนบนบล็อกม่วง/ส้ม');
    }
  };
  lv.checkpoints.forEach(function (c) { notOnColor(c, 'เช็กพอยต์'); });
  notOnColor(lv.start, 'จุดเริ่มต้น');
}

const fixedTargets = function (lv) {
  return lv.coins.map(function (c) { return { tx: c.tx, ty: c.ty, what: 'เหรียญ' }; })
    .concat(lv.items.map(function (it) { return { tx: it.tx, ty: it.ty, what: 'ไอเทม ' + it.type }; }))
    .concat(bossTargets(lv));
};

function roomCheckpoint(lv, room) {
  const inside = lv.checkpoints.find(inRoom(room));
  if (inside || !lv.boss || !inRoom(room)(lv.boss)) return inside;
  return lv.checkpoints.find(c => c.tx === room.tx0 - 3);
}

/**
 * งานจำลองของกฎ 1 และกฎ 3 (ลำดับเดียวกับที่พิมพ์ผลเสมอ)
 *   กฎ 1: ทุกเหรียญ/ไอเทมเข้าถึงได้จากจุดเริ่ม สถานะม่วง
 *   กฎ 3: แต่ละห้องเข้าถึงได้จากเช็กพอยต์ของห้อง (ห้อง 0 = จุดเริ่ม สถานะม่วงเท่านั้น)
 */
function planFixedReach(lv, label, chars) {
  const jobs = [];
  chars.forEach(function (ch) { jobs.push({ kind: 'fixed1', charId: ch.id, weight: lv.w * 1.2 }); });
  lv.rooms.forEach(function (room, k) {
    const weight = (room.tx1 - room.tx0 + 1) * 1.5;
    if (k === 0) {
      chars.forEach(function (ch) { jobs.push({ kind: 'fixed3', charId: ch.id, room: 0, sw: 'purple', weight: weight }); });
      return;
    }
    if (!roomCheckpoint(lv, room)) {
      jobs.push({ kind: 'fail', msg: label + ': ห้อง ' + k + ' (คอลัมน์ ' + room.tx0 + '-' + room.tx1 + ') ไม่มีเช็กพอยต์ C', weight: 0 });
      return;
    }
    ['purple', 'orange'].forEach(function (sw) {
      chars.forEach(function (ch) { jobs.push({ kind: 'fixed3', charId: ch.id, room: k, sw: sw, weight: weight }); });
    });
  });
  return jobs;
}

/** กฎ 1 และกฎ 3 */
function fixedReach(lv, label, chars, out) {
  planFixedReach(lv, label, chars).forEach(function (job) { runJob(job, { lv: lv, label: label }, out); });
}

/**
 * กฎ 5 (เตือน ไม่ fail): เหรียญที่ Mew เก็บได้โดยไม่สลับสวิตช์ แต่ Bobo (ไม่สลับเหมือนกัน) เก็บไม่ได้
 *   ตรวจทีละห้อง เริ่มจากเช็กพอยต์ของห้อง (ห้อง 0 = จุดเริ่ม) ทั้งสถานะม่วงและส้ม ไม่ออกนอกห้อง
 *   Mew ลองกระโดดกลางอากาศ และเดินตกขอบพร้อมกดกระโดดค้าง (ลอย) เพิ่มจากท่าปกติ
 *   ห้องที่ไม่มีเช็กพอยต์ข้ามไป (กฎ 3 fail ให้แล้ว); เหรียญเดียวกันเตือนครั้งเดียวพร้อมบอกสถานะที่เจอ
 */
function mewShortcuts(lv, out) {
  lv.rooms.forEach(function (room, k) { mewShortcutRoom(lv, k, out); });
}

/** กฎ 5 ของห้องเดียว (งานย่อยที่แยกรันได้) */
function mewShortcutRoom(lv, k, out) {
  const bobo = CQ.CHARACTERS.find(function (c) { return c.id === 'bobo'; });
  const mew = CQ.CHARACTERS.find(function (c) { return c.id === 'mew'; });
  // ด่านที่ไม่มีบล็อกสี/สวิตช์เลย สถานะม่วงกับส้มให้ผลเหมือนกัน จำลองครั้งเดียวแล้วนับเป็นทั้งสองสี (เทสต์เร็วขึ้น)
  const colorless = !lv.switches.length && !lv.tiles.some(function (t) { return t === CQ.TILE.PURPLE || t === CQ.TILE.ORANGE; });
  const SW_STATES = colorless ? ['purple'] : ['purple', 'orange'];
  const room = lv.rooms[k];
  const from = k === 0 ? lv.start : roomCheckpoint(lv, room);
  if (!from) return;
  const coins = lv.coins.filter(inRoom(room)).map(function (c) { return { tx: c.tx, ty: c.ty }; });
  if (!coins.length) return;
  const states = coins.map(function () { return []; });
  SW_STATES.forEach(function (sw) {
    // stopWhenAll: ได้ครบทุกเหรียญแล้ว got ก็ครบเท่ากับรันจนหมด (ผลเหมือนกัน เร็วขึ้น)
    const base = { start: from, sw: sw, toggles: false, bounds: room, stopWhenAll: true };
    const gotMew = reach(CQ, lv, mew, coins, Object.assign({ airJumps: true, ledgeFloat: true }, base)).got;
    if (!gotMew.size) return; // Mew ไม่ได้เหรียญไหนเลย = ไม่มีทางลัด ไม่ต้องจำลอง Bobo
    const gotBobo = reach(CQ, lv, bobo, coins, base).got;
    coins.forEach(function (c, i) {
      if (gotMew.has(i) && !gotBobo.has(i)) states[i].push.apply(states[i], colorless ? [SW_NAME.purple, SW_NAME.orange] : [SW_NAME[sw]]);
    });
  });
  coins.forEach(function (c, i) {
    if (states[i].length) out.warn('  ⚠ ทางลัด Mew: เหรียญ (' + c.tx + ', ' + c.ty + ') ห้อง ' + k + ' (' + states[i].join(', ') + ')');
  });
}

/** งานของกฎ 5: ทีละห้อง เฉพาะเมื่อเลือก Mew (ไม่เลือก = ข้ามและบอกในผล) */
function planShortcuts(lv, label, chars) {
  if (!chars.some(function (c) { return c.id === 'mew'; })) {
    return [{ kind: 'log', msg: label + ': ข้ามกฎ 5 (ทางลัด Mew) เพราะไม่ได้เลือก Mew', weight: 0 }];
  }
  return lv.rooms.map(function (room, k) { return { kind: 'shortcut', room: k, weight: (room.tx1 - room.tx0 + 1) * 6 }; });
}

// ── รันงานจำลองหนึ่งงาน (ในโปรเซสหลักหรือใน worker) ───────────────────
const levelCache = new Map(); // stage.id -> { lv, pool } แยกต่อโปรเซส (BFS คืนสถานะสวิตช์ของ lv เองทุกครั้ง)
function stageContext(stageId) {
  let c = levelCache.get(stageId);
  if (!c) {
    const stage = CQ.STAGES.find(function (st) { return st.id === stageId; });
    const lv = CQ.parseLevel(stage.sections, { staticPlatforms: true });
    c = { stage: stage, lv: lv, label: stageLabel(stage), pool: stage.fixedCoins ? null : Spawn.buildPool(lv) };
    levelCache.set(stageId, c);
  }
  return c;
}

/**
 * ctx = { lv, label, pool? } (งานของสเตจจริงมี pool; เทสต์ส่ง lv ที่สร้างเอง)
 * job = { kind: 'pool' | 'fixed1' | 'fixed3' | 'shortcut' | 'fail' | 'log', ... } — พิมพ์ผ่าน out
 */
function runJob(job, ctx, out) {
  const lv = ctx.lv, label = ctx.label;
  const ch = job.charId ? CQ.CHARACTERS.find(function (c) { return c.id === job.charId; }) : null;
  switch (job.kind) {
    case 'pool':
      checkReach(lv, ch, poolTargets(lv, ctx.pool), label, {}, out);
      break;
    case 'fixed1':
      checkReach(lv, ch, fixedTargets(lv), label + ' จากจุดเริ่ม (' + SW_NAME.purple + ')', { sw: 'purple' }, out);
      break;
    case 'fixed3': {
      const room = lv.rooms[job.room];
      const tg = fixedTargets(lv).filter(inRoom(room));
      if (job.room === 0) {
        checkReach(lv, ch, tg, label + ' ห้อง 0 จากจุดเริ่ม (' + SW_NAME.purple + ')', { sw: 'purple', bounds: room }, out);
      } else {
        const cp = roomCheckpoint(lv, room);
        checkReach(lv, ch, tg, label + ' ห้อง ' + job.room + ' จากเช็กพอยต์ (' + SW_NAME[job.sw] + ')', { start: cp, sw: job.sw, bounds: { tx0: Math.min(cp.tx, room.tx0), tx1: room.tx1 } }, out);
      }
      break;
    }
    case 'shortcut': mewShortcutRoom(lv, job.room, out); break;
    case 'fail': out.fail(job.msg); break;
    case 'log': out.log(job.msg); break;
    default: throw new Error('ไม่รู้จักชนิดงาน ' + job.kind);
  }
}

/** รันงานของสเตจหนึ่งใน worker: คืนเหตุการณ์ที่พิมพ์ตามลำดับ [[ชนิด, ข้อความ], ...] */
function runStageJob(stageId, job) {
  const c = stageContext(stageId);
  const col = collector();
  runJob(job, c, col.out);
  return col.events;
}

/** เก็บสิ่งที่ถูกพิมพ์ไว้เล่นซ้ำตามลำดับ (ใช้ข้าม worker และเรียงผลให้เหมือนรันทีละงาน) */
function collector() {
  const events = [];
  return {
    events: events,
    out: {
      fail: function (m) { events.push(['fail', m]); },
      warn: function (m) { events.push(['warn', m]); },
      log: function (m) { events.push(['log', m]); }
    }
  };
}
function replay(events) { events.forEach(function (e) { OUT[e[0]](e[1]); }); }

// ── ทดลองสุ่มแบบรายวัน 1 ปี ───────────────────────────────────────
function checkDaily(lv, pool, stage, out) {
  const fail = out.fail;
  const day0 = new Date(2026, 0, 1);
  const ITEMS = Spawn.itemsFor(stage);
  const MODES = [
    { id: 'normal', name: 'โหมดปกติ', coins: Spawn.coinsFor(stage, 'normal') },
    { id: 'timed', name: 'โหมดจับเวลา', coins: Spawn.coinsFor(stage, 'timed') }
  ];
  MODES.forEach(function (m) {
    let badDays = 0;
    for (let d = 0; d < 366; d++) {
      const date = new Date(day0.getFullYear(), day0.getMonth(), day0.getDate() + d);
      const seed = Spawn.modeSeed(Spawn.dailySeed(date), m.id, stage.id);
      const r = Spawn.pick(pool, lv.w, Spawn.makeRng(seed), { coins: m.coins, items: ITEMS });
      const cells = new Set();
      r.coins.concat(r.items).forEach(function (s) { cells.add(s.tx + ',' + s.ty); });
      const types = {};
      r.items.forEach(function (it) { types[it.type] = (types[it.type] || 0) + 1; });
      const okItems = ITEMS.every(function (t) {
        return types[t] === ITEMS.filter(function (x) { return x === t; }).length;
      });
      if (r.coins.length !== m.coins || r.items.length !== ITEMS.length || cells.size !== r.coins.length + r.items.length || !okItems) {
        badDays++;
        if (badDays <= 5) fail(m.name + ' วันที่ ' + seed + ': ได้เหรียญ ' + r.coins.length + ', ไอเทม ' + r.items.length + ', ตำแหน่งไม่ซ้ำ ' + cells.size);
      }
    }
    const today = Spawn.pick(pool, lv.w, Spawn.makeRng(Spawn.modeSeed(Spawn.dailySeed(), m.id, stage.id)), { coins: m.coins, items: ITEMS });
    out.log(m.name + ' ทดลองสุ่มรายวัน 366 วัน: ' + (366 - badDays) + ' วันผ่าน | วันนี้ (' + Spawn.dailySeed() + '): เหรียญ ' + today.coins.length + ', ไอเทม ' +
      today.items.map(function (i) { return i.type + '@' + i.tx; }).join(' '));
  });
}

/** จำนวน worker: --jobs / CQ_CHECK_JOBS ถ้าไม่กำหนดใช้จำนวนแกน CPU (ไม่เกินจำนวนงาน) */
function resolveJobs(taskCount) {
  const cores = os.availableParallelism ? os.availableParallelism() : os.cpus().length;
  const want = jobsOption > 0 ? jobsOption : cores;
  return Math.max(1, Math.min(want, taskCount));
}

/**
 * ลำดับที่พิมพ์ = ต่อสเตจ: ส่วนเบา → งานจำลองตามแผน → ส่วนท้าย (ไม่ว่าจะรันขนานกี่ตัวผลก็เรียงแบบนี้เสมอ)
 * steps[i] = { events } เมื่อพร้อมพิมพ์ ({ run } = ต้องรันก่อนพิมพ์ ใช้กับส่วนท้ายที่เบา)
 */
async function main() {
  const startedAt = Date.now();
  const steps = [], tasks = [];
  stages.forEach(function (stage) {
    const col = collector();
    const prep = stagePrep(stage, col.out);
    steps.push({ events: col.events });
    prep.jobs.forEach(function (job) {
      const step = { stageId: stage.id, job: job, events: null };
      steps.push(step);
      tasks.push(step);
    });
    steps.push({ run: function () { const c = collector(); prep.after(c.out); return c.events; } });
  });

  let next = 0;
  const flush = function () {
    while (next < steps.length) {
      const st = steps[next];
      if (!st.events && st.run) st.events = st.run();
      if (!st.events) return;
      replay(st.events);
      next++;
    }
  };

  const heavy = tasks.filter(function (t) { return t.job.weight > 0; });
  const nWorkers = resolveJobs(heavy.length);
  if (nWorkers <= 1) {
    // ทีละงานในโปรเซสเดียว (ผลเหมือนกันทุกอย่าง ใช้ตอนดีบัก/เครื่องแกนเดียว)
    tasks.forEach(function (t) { t.events = runStageJob(t.stageId, t.job); flush(); });
    flush();
  } else {
    // งานที่ไม่หนัก (weight 0 เช่น แจ้งข้อความ) รันในโปรเซสหลักทันที ที่เหลือแจกงานหนักสุดก่อนให้ worker ที่ว่าง
    tasks.forEach(function (t) { if (!(t.job.weight > 0)) t.events = runStageJob(t.stageId, t.job); });
    const queue = heavy.slice().sort(function (a, b) { return b.job.weight - a.job.weight; });
    const { Worker } = require('worker_threads');
    await new Promise(function (resolve, reject) {
      let pending = queue.length, alive = 0;
      const workers = [];
      const finish = function (err) {
        workers.forEach(function (w) { w.terminate(); });
        if (err) reject(err); else resolve();
      };
      for (let k = 0; k < nWorkers; k++) {
        const w = new Worker(path.join(__dirname, 'lib', 'check-worker.js'));
        workers.push(w);
        alive++;
        let current = null;
        const give = function () {
          current = queue.shift();
          if (current) w.postMessage({ stageId: current.stageId, job: current.job });
        };
        w.on('message', function (m) {
          if (m.error) { finish(new Error(m.error)); return; }
          current.events = m.events;
          flush();
          if (--pending === 0) { finish(); return; }
          give();
        });
        w.on('error', finish);
        give();
      }
      if (!pending) finish();
    });
    flush();
  }

  const secs = (Date.now() - startedAt) / 1000;
  console.log('ใช้เวลา ' + (secs >= 120 ? (secs / 60).toFixed(1) + ' นาที' : secs.toFixed(0) + ' วินาที') + ' (' + nWorkers + ' worker, ' + tasks.length + ' งาน)');
  if (failed) {
    console.log('ผลตรวจ: ไม่ผ่าน');
    process.exit(1);
  }
  console.log('ผลตรวจ: ผ่าน ✓');
}

if (require.main === module) {
  main().catch(function (e) { console.error(e); process.exit(1); });
}
module.exports = {
  CQ: CQ, bossTargets: bossTargets, checkReach: checkReach, checkFixed: checkFixed, fixedCounts: fixedCounts, fixedLayout: fixedLayout, fixedReach: fixedReach,
  mewShortcuts: mewShortcuts, planFixedReach: planFixedReach, planShortcuts: planShortcuts, runJob: runJob, runStageJob: runStageJob, collector: collector
};
