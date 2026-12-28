/*
 * Coin Quest — Stage 4: บอสราชาฟักทอง โล่สีคู่กับบล็อกสวิตช์ม่วง/ส้ม
 * (ตรรกะล้วน ไม่ยุ่งกับ DOM: โมดูลนี้แค่รายงานเหตุการณ์และบอกกรอบชน
 *  ส่วนการเสียพลังของผู้เล่น เสียง ข้อความ และการสร้างฟักทองอยู่ใน js/main.js)
 *
 * โล่: สีตรงข้ามกับ lv.sw ตอนเกิด แตกเมื่อ lv.sw เป็นสีเดียวกับโล่ แล้วเปิดช่องให้ยิง OPEN วินาที
 */
(function (root) {
  'use strict';
  const CQ = root.CQ = root.CQ || {};
  const W = CQ.World;
  const P = CQ.PHYS;
  const T = P.T;

  const KING = {
    W: 88, H: 84,          // ขนาดตัว (px)
    HP: 46,                // พลังชีวิต
    HALF: 23,              // ถึงค่านี้แล้วโกรธ และโล่กลับทันที
    SPEED: 34,             // ความเร็วเดิน
    RANGE: 6,              // เดินไป-กลับได้กี่ช่อง (ไปทางซ้ายจากจุดเริ่ม)
    WAKE: 5 * T,           // ผู้เล่นเข้าใกล้ในระยะนี้ บอสจะตื่น (เห็นตัวในจอแล้ว แม้มือถือแนวตั้ง)
    OPEN: 6,               // เวลาที่โล่แตก (วินาที) รวมช่วงมึน
    STUN: 1.5,             // มึนหลังโล่แตก
    WIND_FIRE: 0.7,        // เวลาเตือนก่อนแต่ละท่า
    WIND_SLAM: 0.6,
    WIND_CALL: 0.6,
    REST: 1.8,             // พักระหว่างท่า
    REST_ANGRY: 1.15,
    FIRE_SPEED: 200,
    FIRE_R: 8,
    FIRE_LIFE: 4.5,
    // เวลาที่ค้างภาพ (ใช้วาดเท่านั้น ไม่มีผลต่อกติกา)
    SPIT: 0.3,             // ท่าพ่นหลังปล่อยลูกไฟ
    LAND: 0.24,            // ท่าตัวแบนหลังทุบพื้น
    WINCE: 0.22,           // ท่าสะดุ้งตอนโดนยิง (กะพริบขาว 0.12 แล้วเห็นสีเต็มอีก 0.1)
    WINCE_GAP: 1.2,        // เว้นช่วงก่อนสะดุ้งอีกครั้ง โดนยิงรัวจึงยังเห็นท่าอื่น
    BLOCK: 0.14,           // โล่โดนยิง
    BREAK: 0.35,           // เศษโล่หลังแตก
    SPREAD: [-0.42, -0.16, 0.1],
    HOP_H: 46,             // ทุบพื้น: กระโดดสูง (px) หัวไม่มุดใต้แผนที่ย่อบนจอเตี้ย
    HOP_T: 0.59,           // ทุบพื้น: เวลาที่ลอย (วินาที)
    WAVE_SPEED: 230,
    WAVE_W: 26,
    WAVE_H: 22,
    WAVE_RANGE: 13 * T,    // จากซ้ายสุดของเขต: กวาดพื้นใต้แท่นส้ม ไม่ถึงแท่นม่วง และจบก่อนลูกไฟถัดไป
    MINIONS: 2             // ฟักทองที่เรียกมาพร้อมกันได้ไม่เกินนี้
  };

  const HOP_G = 8 * KING.HOP_H / (KING.HOP_T * KING.HOP_T); // แรงโน้มถ่วงของบอสเอง ให้ขึ้นถึง HOP_H และลงใน HOP_T
  const SIDE_GAP = 4 * T;  // ที่ว่างด้านหลังบอส ไม่ให้ผู้เล่นถูกตรึงติดผนังขวา
  const WINDS = { windFire: KING.WIND_FIRE, windSlam: KING.WIND_SLAM, windCall: KING.WIND_CALL };

  /** สร้างบอสจาก lv.boss (ช่องที่วาง X = มุมซ้ายล่างของตัวบอส) */
  function makeKing(lv) {
    const b = lv.boss;
    const x = Math.min(b.tx * T, lv.w * T - KING.W - SIDE_GAP);
    const y = (b.ty + 1) * T - KING.H;
    return {
      x: x, y: y, w: KING.W, h: KING.H,
      minX: x - KING.RANGE * T, maxX: x,
      floorY: y,               // ระดับ y ตอนยืนบนพื้น
      hp: KING.HP, hpMax: KING.HP,
      state: 'sleep',          // sleep → fight
      face: -1,
      flash: 0,
      dead: false, deadT: 0, dropped: false,
      shield: null,            // null | 'purple' | 'orange'
      openT: 0,                // เวลาที่โล่ยังแตกอยู่
      stunT: 0,
      act: 'idle',             // idle | windFire | windSlam | windCall | air
      actT: 0,                 // เวลาเตือนที่เหลือ
      // เวลาที่ยังค้างภาพ: ตั้งเฉพาะตอนเกิดเหตุการณ์จริง ใช้วาดเท่านั้น
      spitT: 0,                // พ่นไฟ
      landT: 0,                // ทุบพื้น
      winceT: 0,               // สะดุ้ง (WINCE) + เว้นช่วง (WINCE_GAP)
      blockT: 0,               // โล่โดนยิง
      breakT: 0,               // เศษโล่
      breakColor: null,        // สีของโล่ที่แตก
      rest: KING.REST,         // เวลาถึงท่าถัดไป
      count: 0,                // ลำดับท่าในรอบ
      angered: false,
      noWave: false,           // โล่แตกกลางอากาศ: ลงพื้นแล้วไม่เกิดคลื่น
      walkTo: x,
      vx: 0, vy: 0, t: 0
    };
  }

  function raiseShield(k, lv) {
    k.shield = lv.sw === 'purple' ? 'orange' : 'purple';
    k.openT = 0;
    k.stunT = 0;
  }

  function wake(k, lv, ev) {
    k.state = 'fight';
    k.rest = KING.REST;
    raiseShield(k, lv);
    ev.push({ type: 'wake' });
  }

  function breakShield(k, ev) {
    ev.push({ type: 'shieldBreak', color: k.shield });
    k.breakT = KING.BREAK;
    k.breakColor = k.shield;
    k.blockT = 0;
    k.shield = null;
    k.openT = KING.OPEN;
    k.stunT = KING.STUN;
    k.spitT = 0;
    if (k.act === 'air') k.noWave = true;
    else { k.act = 'idle'; k.actT = 0; } // ยกเลิกท่าเตือน
  }

  function restTime(k) { return k.hp <= KING.HALF ? KING.REST_ANGRY : KING.REST; }

  /** เลือกท่าถัดไปแล้วเริ่มเตือน */
  function startWind(k, minions, ev) {
    const seq = k.angered ? ['windFire', 'windSlam', 'windCall'] : ['windFire', 'windFire', 'windSlam'];
    let act = seq[k.count % seq.length];
    if (act === 'windCall' && minions >= KING.MINIONS) act = 'windFire';
    k.count++;
    k.act = act;
    k.actT = WINDS[act];
    k.spitT = 0;
    ev.push({ type: 'wind', act: act });
  }

  /** ลูกไฟผี 3 ลูกแผ่ออกด้านที่หัน (รูปแบบเดียวกับฟักทองยิงไฟ ใช้ Boss.stepShot ได้) */
  function breathe(k, fires) {
    const x = k.x + k.w / 2 + k.face * (k.w / 2 + 6), y = k.y + k.h - 30;
    KING.SPREAD.forEach(function (s) {
      fires.push({
        x: x, y: y, vx: k.face * KING.FIRE_SPEED, vy: s * KING.FIRE_SPEED,
        r: KING.FIRE_R, kind: 'ghost', t: 0, life: KING.FIRE_LIFE
      });
    });
  }

  /** กระโดดเข้าหาผู้เล่น จุดลงไม่เกินเขตของตัวเอง */
  function leap(k, p) {
    const to = Math.max(k.minX, Math.min(k.maxX, p.x + p.w / 2 - k.w / 2));
    k.act = 'air';
    k.actT = 0;
    k.noWave = false;
    k.vy = -4 * KING.HOP_H / KING.HOP_T;
    k.vx = (to - k.x) / KING.HOP_T;
  }

  /** ลอยกลางอากาศ คืน true เมื่อลงถึงพื้น */
  function fall(k, dt) {
    k.vy = Math.min(k.vy + HOP_G * dt, P.MAX_FALL);
    k.x = Math.max(k.minX, Math.min(k.maxX, k.x + k.vx * dt));
    k.y += k.vy * dt;
    if (k.y < k.floorY) return false;
    k.y = k.floorY;
    k.vx = 0;
    k.vy = 0;
    k.act = 'idle';
    return true;
  }

  function land(k, waves, ev) {
    k.rest = restTime(k);
    if (k.noWave) return;
    k.landT = KING.LAND;
    const cx = k.x + k.w / 2;
    [-1, 1].forEach(function (dir) {
      waves.push({ x: cx + dir * k.w / 2, y: k.y + k.h, dir: dir, dist: 0, t: 0 });
    });
    ev.push({ type: 'slam' });
  }

  /** จบเวลาเตือน: ปล่อยท่า */
  function perform(k, ctx, ev) {
    const act = k.act;
    if (act === 'windSlam') { leap(k, ctx.p); return; }
    k.act = 'idle';
    k.actT = 0;
    k.rest = restTime(k);
    if (act === 'windFire') {
      breathe(k, ctx.fires);
      k.spitT = KING.SPIT;
      ev.push({ type: 'fire' });
    } else if (ctx.minions < KING.MINIONS) {
      // จุดที่ฟักทองโผล่: x = กึ่งกลางตัว, y = ระดับพื้น (px)
      ev.push({ type: 'summon', x: k.x + k.w / 2 + k.face * (k.w / 2 + T / 2), y: k.floorY + k.h });
    }
  }

  function walk(k, dt) {
    if (Math.abs(k.walkTo - k.x) < 2) k.walkTo = k.minX + Math.random() * (k.maxX - k.minX);
    const d = k.walkTo - k.x;
    k.x += Math.sign(d) * Math.min(Math.abs(d), KING.SPEED * dt);
  }

  /**
   * เดินหน้าบอส 1 สเต็ป  ctx = {lv, p, fires, waves, minions}
   * minions = จำนวนฟักทองที่บอสเรียกซึ่งยังไม่ตาย, ev = เหตุการณ์
   */
  function stepKing(k, ctx, dt, ev) {
    const lv = ctx.lv, p = ctx.p;
    k.t += dt;
    if (k.flash > 0) k.flash = Math.max(0, k.flash - dt);
    if (k.spitT > 0) k.spitT = Math.max(0, k.spitT - dt);
    if (k.landT > 0) k.landT = Math.max(0, k.landT - dt);
    if (k.winceT > 0) k.winceT = Math.max(0, k.winceT - dt);
    if (k.blockT > 0) k.blockT = Math.max(0, k.blockT - dt);
    if (k.breakT > 0) k.breakT = Math.max(0, k.breakT - dt);
    if (k.dead) {
      k.deadT += dt;
      if (k.act === 'air') fall(k, dt); // ตายกลางอากาศ: ร่วงถึงพื้นก่อน
      return;
    }
    const dx = p.x + p.w / 2 - (k.x + k.w / 2);
    if (k.state === 'sleep') {
      if (!p.dead && Math.abs(dx) < KING.WAKE) wake(k, lv, ev);
      return;
    }

    // โล่ก่อนท่าโจมตี (สเต็ปที่โล่แตกยังไม่นับเวลามึน)
    let broke = false;
    if (k.shield) {
      if (lv.sw === k.shield) { breakShield(k, ev); broke = true; }
    } else {
      k.openT -= dt;
      if (k.openT <= 0) {
        raiseShield(k, lv);
        ev.push({ type: 'shieldUp', color: k.shield });
      }
    }

    const stunned = k.stunT > 0;
    if (stunned && !broke) k.stunT = Math.max(0, k.stunT - dt);
    if (k.act === 'air') {
      if (fall(k, dt)) land(k, ctx.waves, ev);
      return;
    }
    if (stunned) return;
    if (Math.abs(dx) > 12) k.face = dx < 0 ? -1 : 1;
    if (k.act !== 'idle') {
      k.actT -= dt;
      if (k.actT <= 0) perform(k, ctx, ev);
      return;
    }
    walk(k, dt);
    k.rest -= dt;
    if (k.rest <= 0) startWind(k, ctx.minions, ev);
  }

  /** บอสโดนกระสุน ยิงตอนหลับ = ปลุก (ไม่ลดพลัง) */
  function hitKing(k, lv, dmg, ev) {
    if (k.dead) return;
    if (k.state === 'sleep') { wake(k, lv, ev); return; }
    if (k.shield) { k.blockT = KING.BLOCK; ev.push({ type: 'block' }); return; }
    // ครั้งแรกที่ถึงครึ่ง นัดเดียวลดข้ามครึ่งไม่ได้
    const floor = k.angered ? 0 : KING.HALF;
    const hp = Math.max(floor, k.hp - dmg);
    const dealt = k.hp - hp;
    k.hp = hp;
    k.flash = 0.12;
    if (k.winceT <= 0) k.winceT = KING.WINCE + KING.WINCE_GAP;
    if (hp <= 0) {
      k.dead = true;
      k.deadT = 0;
      k.stunT = 0;
      k.spitT = 0;
      k.openT = 0;
      if (k.act === 'air') k.noWave = true;
      else k.act = 'idle';
      k.actT = 0;
      ev.push({ type: 'down' });
      return;
    }
    ev.push({ type: 'hit', dmg: dealt });
    if (!k.angered && hp <= KING.HALF) {
      k.angered = true;
      k.count = 0;
      k.rest = Math.max(k.rest, KING.REST_ANGRY);
      ev.push({ type: 'angry' });
      raiseShield(k, lv);
      ev.push({ type: 'shieldUp', color: k.shield });
    }
  }

  /** กรอบที่กระสุนยิงโดน / กรอบที่ชนผู้เล่นแล้วเสียพลังชีวิต */
  function kingBox(k) { return { x: k.x + 6, y: k.y + 8, w: k.w - 12, h: k.h - 8 }; }
  function kingTouchBox(k) { return { x: k.x + 10, y: k.y + 16, w: k.w - 20, h: k.h - 16 }; }

  // ── คลื่นจากการทุบพื้น: x = กึ่งกลางคลื่น, y = ระดับพื้น ─────────
  /** เลื่อนคลื่น คืน 'gone' เมื่อไปสุดระยะหรือชนบล็อกทึบ */
  function stepWave(w, lv, dt) {
    const d = KING.WAVE_SPEED * dt;
    w.t += dt;
    w.x += w.dir * d;
    w.dist += d;
    if (w.dist >= KING.WAVE_RANGE) return 'gone';
    if (W.isSolid(lv, Math.floor((w.x + w.dir * KING.WAVE_W / 2) / T), Math.floor((w.y - 1) / T))) return 'gone';
    return null;
  }

  function waveBox(w) { return { x: w.x - KING.WAVE_W / 2, y: w.y - KING.WAVE_H, w: KING.WAVE_W, h: KING.WAVE_H }; }

  CQ.PumpkinKing = {
    KING: KING,
    makeKing: makeKing,
    stepKing: stepKing,
    hitKing: hitKing,
    kingBox: kingBox,
    kingTouchBox: kingTouchBox,
    stepWave: stepWave,
    waveBox: waveBox
  };
})(typeof window !== 'undefined' ? window : globalThis);
