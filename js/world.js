/*
 * Coin Quest — ฟิสิกส์และการชน (ไม่ยุ่งกับ DOM จึงใช้ร่วมกับตัวตรวจด่านใน Node ได้)
 */
(function (root) {
  'use strict';
  const CQ = root.CQ = root.CQ || {};
  const TILE = CQ.TILE;
  const T = 32;
  const EPS = 1e-4;

  const P = CQ.PHYS = {
    T: T,
    DT: 1 / 120,           // fixed timestep
    GRAVITY: 1900,
    MAX_FALL: 900,
    RUN: 210,
    ACC_GROUND: 2200,
    DEC_GROUND: 2600,
    ACC_AIR: 1500,
    DEC_AIR: 300,
    JUMP_V: 640,
    JUMP_CUT: 0.5,         // ปล่อยปุ่มกระโดดระหว่างลอยขึ้น = กระโดดเตี้ยลง
    COYOTE: 0.09,          // ยังกระโดดได้แม้เพิ่งเดินพ้นขอบ
    BUFFER: 0.12,          // กดกระโดดก่อนถึงพื้นเล็กน้อยก็ยังนับ
    SPRING_V: 980,
    STOMP_V: 430,
    AIR_JUMP_V: 590,       // กระโดดชั้นที่ 2 (ปีก)
    MUSH_SPEED: 1.5,       // ตัวคูณความเร็ว (เห็ด)
    POWER_TIME: 10,        // ระยะเวลาไอเทม (วินาที)
    PW: 20,
    PH: 28,
    SLIME_W: 26,
    SLIME_H: 18,
    SLIME_SPEED: 42,
    BOAR_W: 30,
    BOAR_H: 20,
    BOAR_SPEED: 55,        // เร็วกว่าสไลม์เล็กน้อย
    STUN_TIME: 5,          // หมูป่าสลบหลังโดนเหยียบ (วินาที)
    GUARD_TIME: 5,         // อมตะหลังกันตาย (ความสามารถของ Aclaire)
    GUARD_REGEN: 10,       // เวลาฟื้นโล่หลังใช้งาน
    HURT_BOUNCE: 380,      // แรงเด้งตอนกันตายได้
    HURT_INVULN: 1.5,      // อมตะชั่วคราวหลังเสียพลังชีวิต (Boss Stage)
    COIN_R: 10
  };

  function tileAt(lv, tx, ty) {
    if (tx < 0 || tx >= lv.w) return TILE.GROUND; // ขอบซ้าย/ขวาของด่านเป็นกำแพง
    if (ty < 0 || ty >= lv.h) return TILE.EMPTY;
    return lv.tiles[ty * lv.w + tx];
  }

  function isSolid(lv, tx, ty) {
    const t = tileAt(lv, tx, ty);
    if (t === TILE.GROUND || t === TILE.BRICK || t === TILE.SWITCH) return true;
    // บล็อกม่วง/ส้ม: ทึบเฉพาะฝั่งที่ตรงกับสถานะ และต้องไม่อยู่ใน pending (ยังมีตัวทับอยู่)
    if (t === TILE.PURPLE || t === TILE.ORANGE) {
      if (lv.sw !== (t === TILE.PURPLE ? 'purple' : 'orange')) return false;
      return !(lv.swPending && lv.swPending.has(ty * lv.w + tx));
    }
    return false;
  }

  function isOneWay(lv, tx, ty) {
    const t = tileAt(lv, tx, ty);
    return t === TILE.ONEWAY || t === TILE.CLOUD;
  }

  function overlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  function approach(v, target, delta) {
    return v < target ? Math.min(v + delta, target) : Math.max(v - delta, target);
  }

  /** เลื่อนแนวนอน คืนค่า true ถ้าชนกำแพง */
  function moveX(b, dx, lv) {
    if (dx === 0) return false;
    b.x += dx;
    const ty0 = Math.floor(b.y / T);
    const ty1 = Math.floor((b.y + b.h - EPS) / T);
    if (dx > 0) {
      const tx = Math.floor((b.x + b.w - EPS) / T);
      for (let ty = ty0; ty <= ty1; ty++) {
        if (isSolid(lv, tx, ty)) { b.x = tx * T - b.w; return true; }
      }
    } else {
      const tx = Math.floor(b.x / T);
      for (let ty = ty0; ty <= ty1; ty++) {
        if (isSolid(lv, tx, ty)) { b.x = (tx + 1) * T; return true; }
      }
    }
    return false;
  }

  /** เลื่อนแนวตั้ง จัดการพื้นทึบ แผ่นไม้ทางเดียว และแพลตฟอร์มเคลื่อนที่ คืนค่า 'head' ถ้าหัวชนเพดาน */
  function moveY(b, dy, lv, platforms) {
    const prevBottom = b.y + b.h;
    b.y += dy;
    b.onGround = false;
    b.ride = null;
    if (dy > 0) {
      const bottom = b.y + b.h;
      const ty = Math.floor((bottom - EPS) / T);
      const top = ty * T;
      const tx0 = Math.floor(b.x / T);
      const tx1 = Math.floor((b.x + b.w - EPS) / T);
      for (let tx = tx0; tx <= tx1; tx++) {
        if (isSolid(lv, tx, ty) || (isOneWay(lv, tx, ty) && prevBottom <= top + 0.01)) {
          b.y = top - b.h;
          b.vy = 0;
          b.onGround = true;
          return 'ground';
        }
      }
      if (platforms) {
        for (let i = 0; i < platforms.length; i++) {
          const pl = platforms[i];
          // เทียบกับผิวแพลตฟอร์มก่อนขยับในเฟรมนี้ (pl.dy ขาขึ้นเท่านั้น) ไม่งั้นแพลตฟอร์มขาขึ้นจะวิ่งหนีเท้าแล้วทะลุ
          if (b.x + b.w > pl.x && b.x < pl.x + pl.w && prevBottom <= pl.y - Math.min(pl.dy || 0, 0) + 0.01 && bottom >= pl.y) {
            b.y = pl.y - b.h;
            b.vy = 0;
            b.onGround = true;
            b.ride = pl;
            return 'platform';
          }
        }
      }
    } else if (dy < 0) {
      const ty = Math.floor(b.y / T);
      const tx0 = Math.floor(b.x / T);
      const tx1 = Math.floor((b.x + b.w - EPS) / T);
      let hitTx = -1;
      for (let tx = tx0; tx <= tx1; tx++) {
        if (isSolid(lv, tx, ty)) {
          if (hitTx < 0 || tileAt(lv, tx, ty) === TILE.SWITCH) hitTx = tx; // ถ้าชนหลายช่อง ให้สวิตช์มาก่อน
        }
      }
      if (hitTx >= 0) {
        b.y = (ty + 1) * T;
        b.vy = 0;
        b.bonkTx = hitTx;
        b.bonkTy = ty;
        return 'head';
      }
    }
    return null;
  }

  const DEFAULT_STATS = { run: 1, accel: 1, jump: 1 };

  /**
   * ch = ตัวละครจาก CQ.CHARACTERS (ไม่ใส่ = ค่าพื้นฐาน)
   * hp = พลังชีวิต (Boss Stage) ไม่ใส่/0 = โดนครั้งเดียวพลาดแบบสเตจปกติ
   */
  function makePlayer(tx, ty, ch, hp) {
    const ab = (ch && ch.ability) || {};
    const x = tx * T + (T - P.PW) / 2, y = (ty + 1) * T - P.PH;
    return {
      x: x,
      y: y,
      w: P.PW, h: P.PH,
      vx: 0, vy: 0,
      face: 1,
      onGround: false, ride: null,
      coyote: 0, buffer: 0, jumping: false,
      prevBottom: 0,
      dead: false, invuln: 0,
      airJumps: 0,
      ch: ch ? ch.id : 'bobo',
      st: ch ? ch.stats : DEFAULT_STATS, // ตัวคูณความเร็ว/ความเร่ง/แรงกระโดดของตัวละคร
      // ความสามารถของตัวละคร
      airJumpsMax: ab.airJumps || 0,     // กระโดดกลางอากาศได้กี่ครั้ง (ไม่รวมปีก)
      floatMax: ab.float || 0,           // ลอยตัวได้กี่วินาทีต่อการอยู่กลางอากาศหนึ่งช่วง
      floatT: ab.float || 0,
      floating: false,
      guard: ab.guard || 0,              // กันตายได้อีกกี่ครั้ง
      guardMax: ab.guard || 0,
      guardCooldown: 0,
      hp: hp || 0,                       // พลังชีวิต (Boss Stage)
      hpMax: hp || 0,
      safeX: x, safeY: y,                // จุดยืนปลอดภัยล่าสุด (ตกเหวแล้วกลับมาที่นี่)
      pw: { wing: 0, mush: 0, star: 0 } // เวลาที่เหลือของไอเทมแต่ละชนิด (วินาที)
    };
  }

  /** เติมจำนวนกระโดดกลางอากาศ (ของตัวละคร + ปีก 1 ครั้ง) */
  function refillAirJumps(p) {
    p.airJumps = (p.airJumpsMax || 0) + (p.pw && p.pw.wing > 0 ? 1 : 0);
  }

  function bounce(p, v) {
    p.vy = -v;
    p.jumping = false;
    p.onGround = false;
    p.ride = null;
    p.coyote = 0;
  }

  /**
   * ผู้เล่นโดนหนามหรือศัตรู: ถ้ามีกันตาย (Aclaire) จะไม่ตาย เด้งตัวและอมตะชั่วคราว
   * Boss Stage (hpMax > 0): เสียพลังชีวิต 1 ขีดแล้วอมตะชั่วคราว พลาดเมื่อพลังชีวิตหมด
   * คืนค่า true ถ้าตาย
   */
  function hurt(p, ev, cause) {
    if (p.guard > 0) {
      p.guard--;
      p.guardCooldown = P.GUARD_REGEN;
      p.invuln = P.GUARD_TIME;
      bounce(p, P.HURT_BOUNCE);
      if (ev) ev.push({ type: 'guard', cause: cause });
      return false;
    }
    if (p.hpMax > 0 && p.hp > 1) {
      p.hp--;
      p.invuln = P.HURT_INVULN;
      bounce(p, P.HURT_BOUNCE * 0.8);
      if (ev) ev.push({ type: 'hurt', cause: cause });
      return false;
    }
    if (p.hpMax > 0) p.hp = 0;
    p.dead = true;
    if (ev) ev.push({ type: 'die', cause: cause });
    return true;
  }

  /**
   * เดินหน้าฟิสิกส์ผู้เล่น 1 สเต็ป
   * inp = { left, right, jump, jumpPressed }  ev = array สำหรับเก็บเหตุการณ์ (jump/land/spring/die/bonk)
   */
  function stepPlayer(p, inp, lv, dt, ev) {
    if (p.guardCooldown > 0) {
      p.guardCooldown = Math.max(0, p.guardCooldown - dt);
      if (p.guardCooldown === 0) p.guard = p.guardMax;
    }

    // ยืนบนแพลตฟอร์มเคลื่อนที่ → เคลื่อนตาม (แนวนอนก่อน แล้วค่อยแนวตั้ง)
    if (p.ride && p.ride.dx) moveX(p, p.ride.dx, lv);
    if (p.ride && p.ride.dy) {
      const ride = p.ride;
      // moveY ล้าง onGround/ride ทุกครั้ง จึงคืนค่าให้ถ้ายังไม่โดนเพดานหรือพื้นทึบ (ไม่งั้นโคโยตี้/กระโดดจะเพี้ยน)
      if (!moveY(p, ride.dy, lv, null) && p.vy >= 0 && !p.onGround) { p.onGround = true; p.ride = ride; }
    }
    p.prevBottom = p.y + p.h; // คิดหลังขยับตามแพลตฟอร์ม ไม่งั้นเหยียบศัตรู/ลงแพลตฟอร์มคลาดเคลื่อน

    const pw = p.pw;
    const st = p.st || DEFAULT_STATS;
    const speedMul = pw && pw.mush > 0 ? P.MUSH_SPEED : 1;
    const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (dir !== 0) p.face = dir;
    let accel;
    if (p.onGround) accel = (dir === 0 || p.vx * dir < 0) ? P.DEC_GROUND : P.ACC_GROUND;
    else accel = dir === 0 ? P.DEC_AIR : P.ACC_AIR;
    p.vx = approach(p.vx, dir * P.RUN * st.run * speedMul, accel * st.accel * speedMul * dt);

    p.coyote = p.onGround ? P.COYOTE : Math.max(0, p.coyote - dt);
    p.buffer = inp.jumpPressed ? P.BUFFER : Math.max(0, p.buffer - dt);
    if (p.onGround) {
      refillAirJumps(p);
      p.floatT = p.floatMax;
    }

    if (p.buffer > 0 && p.coyote > 0) {
      p.vy = -P.JUMP_V * st.jump;
      if (p.ride) p.vx += p.ride.vx;
      p.buffer = 0;
      p.coyote = 0;
      p.onGround = false;
      p.ride = null;
      p.jumping = true;
      if (ev) ev.push({ type: 'jump' });
    } else if (inp.jumpPressed && p.airJumps > 0 && !p.onGround) {
      // กระโดดกลางอากาศ (ต้องกดใหม่ ไม่ใช้ jump buffer) ใช้ของตัวละครก่อน ครั้งสุดท้ายเป็นของปีก
      const wing = !!pw && pw.wing > 0 && p.airJumps <= 1;
      p.vy = -P.AIR_JUMP_V * st.jump;
      p.airJumps--;
      p.buffer = 0;
      p.ride = null;
      p.jumping = true;
      if (ev) ev.push({ type: 'airjump', wing: wing });
    }
    if (p.jumping && !inp.jump && p.vy < 0) {
      p.vy *= P.JUMP_CUT;
      p.jumping = false;
    }

    p.vy = Math.min(p.vy + P.GRAVITY * dt, P.MAX_FALL);
    if (p.vy >= 0) p.jumping = false;

    // ลอยตัว (Mew): กดกระโดดค้างกลางอากาศตอนเริ่มตก = ลอยนิ่งที่ความสูงเดิม จนกว่าเวลาลอยจะหมด
    const wasFloating = p.floating;
    p.floating = false;
    if (p.floatMax > 0 && !p.onGround && inp.jump && p.vy >= 0 && p.floatT > 0) {
      p.vy = 0;
      p.floatT = Math.max(0, p.floatT - dt);
      p.floating = true;
      if (!wasFloating && ev) ev.push({ type: 'float' });
    }

    if (moveX(p, p.vx * dt, lv)) p.vx = 0;

    const wasGround = p.onGround;
    const fallSpeed = p.vy;
    const hit = moveY(p, p.vy * dt, lv, lv.platforms);
    if (hit === 'head') {
      p.jumping = false;
      if (ev) ev.push({ type: 'bonk', tx: p.bonkTx, ty: p.bonkTy });
    }
    if (p.onGround && !wasGround && ev) ev.push({ type: 'land', speed: fallSpeed });

    // หนามและสปริง
    const tx0 = Math.floor(p.x / T), tx1 = Math.floor((p.x + p.w - EPS) / T);
    const ty0 = Math.floor(p.y / T), ty1 = Math.floor((p.y + p.h - EPS) / T);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const t = tileAt(lv, tx, ty);
        if (t === TILE.SPIKE) {
          if ((pw && pw.star > 0) || p.invuln > 0) continue; // ดาว/ช่วงอมตะ: หนามทำอะไรไม่ได้
          if (overlap(p.x + 3, p.y + 4, p.w - 6, p.h - 4, tx * T + 4, ty * T + 16, 24, 16)) {
            if (hurt(p, ev, 'spike')) return;
          }
        } else if (t === TILE.SPRING && p.vy >= 0) {
          const top = ty * T + 18;
          if (overlap(p.x, p.y, p.w, p.h, tx * T + 3, top, 26, 14)) {
            p.y = top - p.h;
            p.vy = -P.SPRING_V;
            p.jumping = false;
            p.onGround = false;
            p.ride = null;
            p.coyote = 0;
            refillAirJumps(p);
            if (ev) ev.push({ type: 'spring', tx: tx, ty: ty });
          }
        }
      }
    }

    // Boss Stage: จำจุดยืนปลอดภัยล่าสุด (พื้นทึบ/แผ่นไม้ใต้เท้าทั้งสองข้าง ไม่ติดหนาม)
    if (p.hpMax > 0 && p.onGround && !p.ride && !(p.invuln > 0)) {
      const fy = Math.floor((p.y + p.h + 1) / T);
      const l = Math.floor((p.x - 4) / T), r = Math.floor((p.x + p.w + 4) / T);
      let safe = true;
      for (let tx = l; tx <= r && safe; tx++) {
        if (!isSolid(lv, tx, fy) && !isOneWay(lv, tx, fy)) safe = false;
        if (tileAt(lv, tx, fy - 1) === TILE.SPIKE) safe = false;
      }
      if (safe) { p.safeX = p.x; p.safeY = p.y; }
    }

    if (p.y > lv.h * T + 40) {
      if (p.hpMax > 0 && p.hp > 1) {
        // Boss Stage: ตกเหวเสียพลังชีวิต 1 ขีด แล้วกลับไปยืนที่จุดปลอดภัยล่าสุด
        p.hp--;
        p.x = p.safeX;
        p.y = p.safeY;
        p.vx = 0;
        bounce(p, 0);
        p.invuln = P.HURT_INVULN;
        if (ev) ev.push({ type: 'fell' });
        return;
      }
      if (p.hpMax > 0) p.hp = 0;
      p.dead = true;
      if (ev) ev.push({ type: 'die', cause: 'fall' });
    }
  }

  function makeSlime(tx, ty) {
    return {
      kind: 'slime',
      x: tx * T + (T - P.SLIME_W) / 2,
      y: (ty + 1) * T - P.SLIME_H,
      w: P.SLIME_W, h: P.SLIME_H,
      vx: 0, vy: 0, dir: -1, speed: P.SLIME_SPEED,
      onGround: false, ride: null,
      dead: false, deadT: 0, t: (tx * 0.37) % 1
    };
  }

  /** หมูป่า: เดินเร็วกว่าสไลม์ เหยียบแล้วสลบ STUN_TIME วินาที ไม่มีวันตาย */
  function makeBoar(tx, ty) {
    return {
      kind: 'boar',
      x: tx * T + (T - P.BOAR_W) / 2,
      y: (ty + 1) * T - P.BOAR_H,
      w: P.BOAR_W, h: P.BOAR_H,
      vx: 0, vy: 0, dir: -1, speed: P.BOAR_SPEED,
      onGround: false, ride: null,
      dead: false, deadT: 0, t: (tx * 0.37) % 1,
      stunT: 0,     // เวลาสลบที่เหลือ
      walk: 0,      // ระยะที่เดินไป (ใช้ขยับขาตอนวาด)
      safe: false   // ตื่นขณะทับตัวผู้เล่น: ยังไม่ทำร้ายจนกว่าจะแยกกัน
    };
  }

  /** e = { tx, ty, kind } จาก parseLevel */
  function makeEnemy(e) {
    return e.kind === 'boar' ? makeBoar(e.tx, e.ty) : makeSlime(e.tx, e.ty);
  }

  function stepEnemy(e, lv, dt) {
    e.t += dt;
    if (e.dead) { e.deadT += dt; return; }
    if (e.stunT > 0) e.stunT = Math.max(0, e.stunT - dt);
    e.vy = Math.min(e.vy + P.GRAVITY * dt, P.MAX_FALL);
    if (e.onGround && !(e.stunT > 0)) {
      const nx = e.x + e.dir * e.speed * dt;
      const front = e.dir > 0 ? nx + e.w - EPS : nx;
      const ftx = Math.floor(front / T);
      const feet = Math.floor((e.y + e.h - EPS) / T);
      const ft = tileAt(lv, ftx, feet);
      const blocked = isSolid(lv, ftx, feet) || ft === TILE.SPIKE || ft === TILE.SPRING;
      const noFloor = !isSolid(lv, ftx, feet + 1) && !isOneWay(lv, ftx, feet + 1);
      if (blocked || noFloor) e.dir = -e.dir;
      else {
        e.x = nx;
        if (e.walk !== undefined) e.walk += e.speed * dt;
      }
    }
    moveY(e, e.vy * dt, lv, null);
    if (e.y > lv.h * T + 40) e.dead = true;
  }

  function stepPlatform(pl, dt) {
    if (pl.waitT > 0) {
      pl.waitT -= dt;
      pl.dx = 0;
      pl.vx = 0;
      pl.dy = 0;
      pl.vy = 0;
      return;
    }
    if (pl.axis === 'y') {
      // รางแนวตั้ง: dir -1 = ขึ้น, 1 = ลง
      let ny = pl.y + pl.dir * pl.speed * dt;
      if (ny >= pl.maxY) { ny = pl.maxY; pl.dir = -1; pl.waitT = pl.wait; }
      else if (ny <= pl.minY) { ny = pl.minY; pl.dir = 1; pl.waitT = pl.wait; }
      pl.dx = 0;
      pl.vx = 0;
      pl.dy = ny - pl.y;
      pl.vy = pl.dy / dt;
      pl.y = ny;
      return;
    }
    let nx = pl.x + pl.dir * pl.speed * dt;
    if (nx >= pl.maxX) { nx = pl.maxX; pl.dir = -1; pl.waitT = pl.wait; }
    else if (nx <= pl.minX) { nx = pl.minX; pl.dir = 1; pl.waitT = pl.wait; }
    pl.dx = nx - pl.x;
    pl.vx = pl.dx / dt;
    pl.x = nx;
  }

  CQ.World = {
    tileAt: tileAt,
    isSolid: isSolid,
    isOneWay: isOneWay,
    overlap: overlap,
    moveX: moveX,
    moveY: moveY,
    makePlayer: makePlayer,
    stepPlayer: stepPlayer,
    refillAirJumps: refillAirJumps,
    hurt: hurt,
    makeSlime: makeSlime,
    makeBoar: makeBoar,
    makeEnemy: makeEnemy,
    stepEnemy: stepEnemy,
    stepPlatform: stepPlatform
  };
})(typeof window !== 'undefined' ? window : globalThis);
