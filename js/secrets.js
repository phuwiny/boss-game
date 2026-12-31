/*
 * Coin Quest — เหรียญลับ (ไม่ยุ่งกับ DOM จึงใช้ร่วมกับตัวตรวจใน Node ได้)
 *
 * เหรียญลับแยกจาก g.coins โดยตั้งใจ: ไม่นับเป็นเหรียญที่ต้องเก็บ ไม่มีผลกับการจบด่านและสถิติ
 *   zone 'pit' = ล่องหน ปรากฏแบบโปร่งแสงเมื่อผู้เล่นเข้าใกล้ ออกห่างแล้วหายไปอีก
 *   zone 'sky' = อยู่บนเมฆ ทั้งเมฆและเหรียญซ่อนอยู่จนผู้เล่นยืนที่สูงระดับเมฆ แล้วเห็นต่อไปจนจบรอบ
 */
(function (root) {
  'use strict';
  const CQ = root.CQ = root.CQ || {};
  const W = CQ.World;
  const T = CQ.PHYS.T, R = CQ.PHYS.COIN_R;

  const NEAR = 2.5 * T;     // ระยะที่เหรียญล่องหนเริ่มปรากฏ (วัดจากกึ่งกลางตัวผู้เล่น)
  const GHOST_ALPHA = 0.7;  // ความชัดสูงสุดของเหรียญล่องหน
  const FADE = 4;           // ความเร็วการปรากฏ/หายไป (ต่อวินาที)
  const SKY_FADE = 1.6;
  const SKY_RANGE = 12 * T; // ต้องอยู่ห่างเมฆไม่เกินเท่านี้ เมฆจึงปรากฏ

  /** สถานะเหรียญลับของรอบนี้ (null = สเตจไม่มีเหรียญลับ) */
  function make(lv) {
    if (!lv.secrets.length) return null;
    return {
      coins: lv.secrets.map(function (c, i) {
        return { tx: c.tx, ty: c.ty, x: c.x, y: c.y, zone: c.zone, taken: false, phase: i * 0.83, vis: 0 };
      }),
      clouds: lv.clouds,
      collected: 0,
      total: lv.secrets.length,
      skyFound: false,
      skyVis: 0,
      bumpT: null // เวลาที่เก็บล่าสุด (ให้ HUD เด้งตัวเลข)
    };
  }

  function approach(v, target, d) {
    return v < target ? Math.min(target, v + d) : Math.max(target, v - d);
  }

  /** ยืนอยู่สูงระดับเมฆ (ไม่ต่ำกว่าเมฆก้อนที่ต่ำที่สุด) และไม่ไกลจากเมฆ */
  function seesSky(s, p) {
    if (!p.onGround || !s.clouds.length) return false;
    const low = Math.max.apply(null, s.clouds.map(function (c) { return c.ty; }));
    if (p.y + p.h > low * T + 1) return false;
    const cx = p.x + p.w / 2;
    return s.clouds.some(function (c) { return cx > c.tx0 * T - SKY_RANGE && cx < (c.tx1 + 1) * T + SKY_RANGE; });
  }

  /**
   * จำลอง 1 สเต็ป
   * @returns {{found: boolean, picked: {coin, zoneDone: number, zoneTotal: number}[]}} found = เพิ่งพบทางเมฆในสเต็ปนี้
   */
  function step(s, p, dt) {
    const out = { found: false, picked: [] };
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    const reveal = function () { if (!s.skyFound) { s.skyFound = true; out.found = true; } };
    if (!s.skyFound && seesSky(s, p)) reveal();
    s.coins.forEach(function (c) {
      if (c.taken) return;
      if (c.zone === 'pit') c.vis = approach(c.vis, Math.hypot(c.x - cx, c.y - cy) <= NEAR ? 1 : 0, dt * FADE);
      if (!W.overlap(p.x, p.y, p.w, p.h, c.x - R, c.y - R, R * 2, R * 2)) return;
      c.taken = true;
      s.collected++;
      if (c.zone === 'sky') reveal();
      const zone = s.coins.filter(function (o) { return o.zone === c.zone; });
      out.picked.push({ coin: c, zoneDone: zone.filter(function (o) { return o.taken; }).length, zoneTotal: zone.length });
    });
    if (s.skyFound) s.skyVis = approach(s.skyVis, 1, dt * SKY_FADE);
    return out;
  }

  /** ความชัดของเหรียญตอนวาด (0 = มองไม่เห็น) */
  function alpha(s, c) {
    return c.zone === 'sky' ? s.skyVis : c.vis * GHOST_ALPHA;
  }

  CQ.Secrets = { make: make, step: step, alpha: alpha };
})(typeof window !== 'undefined' ? window : globalThis);
