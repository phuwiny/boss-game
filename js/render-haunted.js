/*
 * Coin Quest — ภาพสเตจ 4 Haunted House
 * เติม method ให้ CQ.Renderer.prototype — โหลดหลัง js/render.js
 * วาดจากชีตภาพที่อนุมัติแล้ว (รายชื่อใน HAUNTED_ART) ชีตที่ยังโหลดไม่เสร็จหรือโหลดไม่ได้ใช้ภาพสำรองที่วาดด้วยโค้ดแทนทีละชีต
 * ส่วนที่ไม่มีชีต เช่น ความมืดและคลื่นทุบพื้น วาดด้วยโค้ดเสมอ
 * สไตล์: pixel 16-bit เส้นขอบเข้ม เงา 3 ระดับ / ม่วงเข้ม-น้ำเงินกลางคืน + ส้มฟักทอง + เขียวผีเป็นสีเน้น
 * บล็อกสวิตช์แยกด้วยลาย ไม่ใช่สีอย่างเดียว: ม่วง = พระจันทร์เสี้ยว, ส้ม = สี่เหลี่ยมหน้าฟักทอง
 */
(function (root) {
  'use strict';
  const CQ = root.CQ;
  const Renderer = CQ.Renderer;
  const U = Renderer.util;
  const T = CQ.PHYS.T;
  const TILE = CQ.TILE;
  const rr = U.rr, ellipse = U.ellipse, hash = U.hash, rng = U.rng;
  const GROUND_ROW = 14;

  // ── สีบล็อกสวิตช์: [ขอบเข้ม, เงา, กลาง, สว่าง, ลาย] ──
  const BLOCK = {
    purple: { line: '#1d0f33', dark: '#4c2580', mid: '#7440b8', light: '#a274e6', mark: '#efe2ff' },
    orange: { line: '#3a1606', dark: '#a8460b', mid: '#e06d16', light: '#ffa23f', mark: '#ffe2b0' }
  };
  const LAMP = { purple: '#c48cff', orange: '#ffa340' };
  const GHOST_ALPHA = 0.33; // บล็อกโปร่ง: alpha สูงสุดของทุกพิกเซล (ข้อกำหนด ≤ 0.35)

  // Keep image loading lazy and independent per asset. A failed request leaves the
  // existing procedural renderer available for the entire stage.
  const HAUNTED_ART = {
    bg: 'assets/2026-11-15_haunted-bg.png',
    tiles: 'assets/haunted/2026-11-15_tiles.png',
    blocks: 'assets/haunted/2026-11-15_switch-blocks.png',
    platform: 'assets/haunted/2026-11-15_vplatform.png',
    hop: 'assets/haunted/2026-11-15_pumpkin-hop.png',
    fire: 'assets/haunted/2026-11-15_pumpkin-fire.png',
    fireball: 'assets/haunted/2026-11-15_fireball.png',
    decor: 'assets/haunted/2026-11-15_decor.png',
    king: 'assets/haunted/2026-12-24_pumpkin-king.png',
    kingShield: 'assets/haunted/2026-12-24_pumpkin-king-shield.png'
  };
  Renderer.prototype.hauntedImage = function (key, path) {
    const cache = this.hauntedImages || (this.hauntedImages = {});
    if (cache[key] === undefined) {
      if (typeof Image === 'undefined') return null;
      const img = new Image();
      cache[key] = img;
      img.onload = () => { this.layers = null; this.sprites = {}; };
      img.onerror = () => { cache[key] = false; };
      img.src = path || HAUNTED_ART[key];
    }
    const img = cache[key];
    // รู้ naturalWidth ตั้งแต่ต้นไฟล์มาถึง แต่ยังวาดไม่ได้จนไฟล์ครบ
    return img && img.complete && img.naturalWidth ? img : null;
  };
  Renderer.prototype.preloadHauntedArt = function () {
    Object.keys(HAUNTED_ART).forEach(key => this.hauntedImage(key));
    const art = CQ.CharacterArtV2;
    if (art && art.sheets) Object.keys(art.sheets).forEach(id => this.hauntedImage('hero_' + id, art.sheets[id]));
    // ท่าเสริมเฉพาะตัวละคร (เช่น float ของ Mew) เป็นภาพเดี่ยวขนาดเท่า 1 ช่อง
    if (art && art.extras) Object.keys(art.extras).forEach(id => Object.keys(art.extras[id]).forEach(pose => this.hauntedImage('hero_' + id + '_' + pose, art.extras[id][pose])));
  };

  function sheetCell(c, img, cell, size, dx, dy, dw, dh) {
    c.drawImage(img, (cell % Math.floor(img.naturalWidth / size)) * size,
      Math.floor(cell / Math.floor(img.naturalWidth / size)) * size, size, size, dx, dy, dw, dh);
  }

  /** ลายพระจันทร์เสี้ยว + ดาวเล็ก (บล็อกม่วง) */
  function moonMark(c, P) {
    // เสี้ยว = วงกลมใหญ่ลบวงกลมเล็ก (clip แบบ evenodd ใช้ได้ทั้งบล็อกทึบและโปร่ง)
    c.save();
    c.beginPath();
    c.rect(0, 0, 32, 32);
    c.arc(19, 13, 7, 0, Math.PI * 2);
    c.clip('evenodd');
    c.fillStyle = P.mark;
    ellipse(c, 15, 16, 8, 8); c.fill();
    c.restore();
    c.fillStyle = P.mark;
    c.fillRect(22, 21, 2, 2);
    c.fillRect(24, 8, 1, 1);
  }

  /** ลายกรอบสี่เหลี่ยม + หน้าฟักทอง (บล็อกส้ม) */
  function squareMark(c, P, ink) {
    c.fillStyle = P.mark;
    c.fillRect(7, 7, 18, 2); c.fillRect(7, 23, 18, 2);
    c.fillRect(7, 7, 2, 18); c.fillRect(23, 7, 2, 18);
    c.fillStyle = ink;
    c.beginPath(); c.moveTo(11, 15); c.lineTo(13, 11); c.lineTo(15, 15); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(17, 15); c.lineTo(19, 11); c.lineTo(21, 15); c.closePath(); c.fill();
    c.fillRect(11, 18, 10, 3);
    c.fillStyle = P.mark;
    c.fillRect(13, 18, 2, 1); c.fillRect(17, 18, 2, 1); c.fillRect(15, 20, 2, 1);
  }

  function drawSwitchBlock(c, color, ghost) {
    const P = BLOCK[color];
    if (ghost) {
      // โปร่ง: พื้นจาง + เส้นประ + ลายจาง แล้วคูณ alpha ทั้งช่องให้ไม่เกิน GHOST_ALPHA
      c.fillStyle = P.mid;
      c.globalAlpha = 0.3;
      c.fillRect(2, 2, 28, 28);
      c.globalAlpha = 1;
      c.strokeStyle = P.light;
      c.lineWidth = 2;
      c.setLineDash([4, 3]);
      c.strokeRect(2, 2, 28, 28);
      c.setLineDash([]);
      c.globalAlpha = 0.8;
      if (color === 'purple') moonMark(c, P);
      else squareMark(c, P, P.light);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'destination-in';
      c.fillStyle = 'rgba(0,0,0,' + GHOST_ALPHA + ')';
      c.fillRect(0, 0, 32, 32);
      c.globalCompositeOperation = 'source-over';
      return;
    }
    c.fillStyle = P.line;
    c.fillRect(0, 0, 32, 32);
    c.fillStyle = P.mid;
    c.fillRect(1, 1, 30, 30);
    c.fillStyle = P.light;
    c.fillRect(1, 1, 30, 2); c.fillRect(1, 1, 2, 30);
    c.fillStyle = P.dark;
    c.fillRect(1, 29, 30, 2); c.fillRect(29, 3, 2, 28);
    c.fillStyle = P.line;
    [[4, 4], [26, 4], [4, 26], [26, 26]].forEach(function (b) { c.fillRect(b[0], b[1], 2, 2); });
    if (color === 'purple') moonMark(c, P);
    else squareMark(c, P, P.line);
  }

  /** กล่องสวิตช์: กรอบหิน + ไฟกลมสีตามสถานะ + สัญลักษณ์สถานะ (เสี้ยว/สี่เหลี่ยม) */
  function drawSwitchBox(c, sw) {
    c.fillStyle = '#140c22';
    c.fillRect(0, 0, 32, 32);
    c.fillStyle = '#4a3f5c';
    c.fillRect(1, 1, 30, 30);
    c.fillStyle = '#6d6182';
    c.fillRect(1, 1, 30, 2); c.fillRect(1, 1, 2, 30);
    c.fillStyle = '#2c2438';
    c.fillRect(1, 29, 30, 2); c.fillRect(29, 3, 2, 28);
    c.fillStyle = '#1b1328';
    c.fillRect(6, 6, 20, 20);
    const col = LAMP[sw] || LAMP.purple;
    c.fillStyle = sw === 'orange' ? 'rgba(255,163,64,0.35)' : 'rgba(196,140,255,0.35)';
    ellipse(c, 16, 16, 9.5, 9.5); c.fill();
    c.fillStyle = col;
    ellipse(c, 16, 16, 7, 7); c.fill();
    c.strokeStyle = '#140c22'; c.lineWidth = 1;
    ellipse(c, 16, 16, 7, 7); c.stroke();
    c.fillStyle = '#2a1640';
    if (sw === 'orange') c.fillRect(13, 13, 6, 6);
    else { ellipse(c, 15, 16, 4, 4); c.fill(); c.fillStyle = col; ellipse(c, 17, 14.5, 3.4, 3.4); c.fill(); }
    c.fillStyle = 'rgba(255,255,255,0.8)';
    c.fillRect(12, 11, 2, 2);
    c.fillStyle = '#8c7aa6';
    [[3, 3], [27, 3], [3, 27], [27, 27]].forEach(function (b) { c.fillRect(b[0], b[1], 2, 2); });
  }

  /** พื้นบ้าน: ด้านบนเป็นแผ่นไม้เก่า ใต้ลงไปเป็นหินฐานโทนม่วง */
  function drawHauntedFloor(c, mask, v) {
    const top = mask & 1, left = mask & 2, right = mask & 4;
    c.fillStyle = '#1c1426';
    c.fillRect(0, 0, 32, 32);
    const off = v * 7;
    [[1 - off, 1, 20, 14], [23 - off, 1, 20, 14], [-9 + off, 17, 20, 14], [13 + off, 17, 20, 14], [35 + off, 17, 20, 14]].forEach(function (b) {
      c.fillStyle = '#33283f';
      c.fillRect(b[0], b[1], b[2], b[3]);
      c.fillStyle = '#3f3250';
      c.fillRect(b[0], b[1], b[2], 2);
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(b[0], b[1] + b[3] - 2, b[2], 2);
    });
    c.fillStyle = 'rgba(0,0,0,0.28)';
    if (left) c.fillRect(0, 0, 3, 32);
    if (right) c.fillRect(29, 0, 3, 32);
    if (top) {
      c.fillStyle = '#2a1a12';
      c.fillRect(0, 0, 32, 11);
      c.fillStyle = '#6b4a32';
      c.fillRect(0, 1, 32, 8);
      c.fillStyle = '#8e6646';
      c.fillRect(0, 1, 32, 2);
      c.fillStyle = '#4a3020';
      c.fillRect(0, 6, 32, 1);
      c.fillStyle = '#2a1a12';
      c.fillRect((v * 11 + 9) % 32, 1, 1, 8);
      c.fillRect((v * 11 + 25) % 32, 1, 1, 8);
      c.fillStyle = '#a8a0b8';
      c.fillRect((v * 11 + 5) % 32, 4, 1, 1);
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.fillRect(0, 11, 32, 2);
    }
  }

  /** อิฐผนัง/เพดานบ้านผี top = ด้านบนโล่ง (มีขอบบัว) */
  function drawHauntedBrick(c, top, v) {
    c.fillStyle = '#150e1d';
    c.fillRect(0, 0, 32, 32);
    const bricks = [[1, 1, 14, 9], [17, 1, 14, 9], [1, 12, 6, 9], [9, 12, 14, 9], [25, 12, 6, 9], [1, 23, 14, 8], [17, 23, 14, 8]];
    bricks.forEach(function (b, i) {
      c.fillStyle = (i + v) % 3 === 1 ? '#352847' : '#3d2e52';
      c.fillRect(b[0], b[1], b[2], b[3]);
      c.fillStyle = 'rgba(255,255,255,0.08)';
      c.fillRect(b[0], b[1], b[2], 1);
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(b[0], b[1] + b[3] - 1, b[2], 1);
    });
    if (v === 2) { c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(10, 14, 5, 1); c.fillRect(14, 15, 1, 4); }
    if (top) {
      c.fillStyle = '#5c4d72';
      c.fillRect(0, 0, 32, 4);
      c.fillStyle = '#8c7aa6';
      c.fillRect(0, 0, 32, 1);
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.fillRect(0, 4, 32, 1);
    }
  }

  /** แผ่นไม้ลอย (one-way) ไม้เก่ามีตะปู mask: 1 = ปลายซ้าย, 2 = ปลายขวา */
  function drawHauntedPlank(c, mask) {
    const l = (mask & 1) ? 3 : 0, r = (mask & 2) ? 3 : 0;
    c.fillStyle = '#2e1c14';
    rr(c, l, 0, 32 - l - r, 12, (l || r) ? 3 : 0); c.fill();
    c.fillStyle = '#5a3b2a';
    c.fillRect(l, 1, 32 - l - r, 8);
    c.fillStyle = '#7a5640';
    c.fillRect(l, 1, 32 - l - r, 2);
    c.fillStyle = 'rgba(20,10,6,0.5)';
    c.fillRect(l + 5, 6, 9, 1); c.fillRect(l + 17, 4, 7, 1);
    c.fillStyle = '#a8a0b8';
    c.fillRect(l + 2, 4, 1, 1); c.fillRect(30 - r - 2, 4, 1, 1);
    c.fillStyle = '#4a3a5e';
    if (l) c.fillRect(6, 12, 3, 6);
    if (r) c.fillRect(23, 12, 3, 6);
  }

  /** หนามเหล็กผี (โทนเทาอมม่วง) */
  function drawHauntedSpikes(c) {
    c.fillStyle = '#2a2336';
    c.fillRect(1, 29, 30, 3);
    for (let i = 0; i < 3; i++) {
      const x0 = 1 + i * 10;
      c.fillStyle = '#cfc8ea';
      c.beginPath(); c.moveTo(x0, 30); c.lineTo(x0 + 5, 13); c.lineTo(x0 + 5, 30); c.closePath(); c.fill();
      c.fillStyle = '#7f789c';
      c.beginPath(); c.moveTo(x0 + 5, 13); c.lineTo(x0 + 10, 30); c.lineTo(x0 + 5, 30); c.closePath(); c.fill();
    }
  }

  /** สไปรต์ช่องของสเตจ 4 (แคชตาม key ที่รวมสี+สถานะ) */
  Renderer.prototype.hauntedTileSprite = function (lv, tx, ty, t) {
    const W = CQ.World;
    const tiles = this.hauntedImage('tiles'), blocks = this.hauntedImage('blocks');
    if (t === TILE.PURPLE || t === TILE.ORANGE) {
      const color = t === TILE.PURPLE ? 'purple' : 'orange';
      const ghost = CQ.Switches.isGhost(lv, tx, ty);
      if (blocks) {
        const cell = (color === 'orange' ? 2 : 0) + (ghost ? 1 : 0);
        return this.sprite('hart_block_' + cell, 32, 32, function (c) {
          if (!ghost) { c.fillStyle = color === 'orange' ? '#5a260f' : '#291641'; c.fillRect(0, 0, 32, 32); }
          c.globalAlpha = ghost ? GHOST_ALPHA : 1;
          sheetCell(c, blocks, cell, 64, 0, 0, 32, 32);
          c.globalAlpha = 1;
        });
      }
      return this.sprite('hsw_' + color + (ghost ? '_ghost' : '_solid'), 32, 32, function (c) { drawSwitchBlock(c, color, ghost); });
    }
    if (t === TILE.SWITCH) {
      const sw = lv.sw === 'orange' ? 'orange' : 'purple';
      if (blocks) return this.sprite('hart_switch_' + sw, 32, 32, function (c) { sheetCell(c, blocks, sw === 'orange' ? 6 : 4, 64, 0, 0, 32, 32); });
      return this.sprite('hswitch_' + sw, 32, 32, function (c) { drawSwitchBox(c, sw); });
    }
    if (t === TILE.GROUND) {
      if (tiles) {
        const top = ty > 0 && !W.isSolid(lv, tx, ty - 1);
        return this.sprite('hart_floor_' + (top ? 0 : 1), 32, 32, function (c) { sheetCell(c, tiles, top ? 0 : 1, 64, 0, 0, 32, 32); });
      }
      const solid = function (x, y) { return W.isSolid(lv, x, y); };
      let mask = 0;
      if (ty > 0 && !solid(tx, ty - 1)) mask |= 1;
      if (!solid(tx - 1, ty)) mask |= 2;
      if (!solid(tx + 1, ty)) mask |= 4;
      const v = (tx + ty) % 3;
      return this.sprite('hfloor' + mask + '_' + v, 32, 32, function (c) { drawHauntedFloor(c, mask, v); });
    }
    if (t === TILE.BRICK) {
      if (tiles) return this.sprite('hart_brick', 32, 32, function (c) { sheetCell(c, tiles, 2, 64, 0, 0, 32, 32); });
      const top = ty > 0 && !W.isSolid(lv, tx, ty - 1);
      const v = hash(tx, ty) % 3;
      return this.sprite('hbrick' + (top ? 1 : 0) + '_' + v, 32, 32, function (c) { drawHauntedBrick(c, top, v); });
    }
    if (t === TILE.ONEWAY) {
      if (tiles) return this.sprite('hart_plank', 32, 32, function (c) { sheetCell(c, tiles, 4, 64, 0, 0, 32, 32); });
      let mask = 0;
      if (W.tileAt(lv, tx - 1, ty) !== TILE.ONEWAY) mask |= 1;
      if (W.tileAt(lv, tx + 1, ty) !== TILE.ONEWAY) mask |= 2;
      return this.sprite('hplank' + mask, 32, 32, function (c) { drawHauntedPlank(c, mask); });
    }
    if (t === TILE.SPIKE) return tiles
      ? this.sprite('hart_spike', 32, 32, function (c) { sheetCell(c, tiles, 3, 64, 0, 0, 32, 32); })
      : this.sprite('hspike', 32, 32, drawHauntedSpikes);
    return null;
  };

  // ── ฉากหลัง parallax: ผนังวอลเปเปอร์เก่า หน้าต่างพระจันทร์ + เสา/ม่านใกล้ ๆ ──
  Renderer.prototype.buildHauntedLayers = function (mk) {
    const bg = this.hauntedImage('bg');
    if (bg) {
      const far = mk(1024, 320, function (c, w, h) {
        const sourceH = Math.round(bg.naturalWidth * h / w);
        const sy = Math.round((bg.naturalHeight - sourceH) / 2);
        c.drawImage(bg, 0, Math.max(0, sy), bg.naturalWidth, Math.min(sourceH, bg.naturalHeight), 0, 0, w, h);
      });
      far.fill = '#2a1a22';
      return { far: far };
    }
    const layers = {
      far: mk(1024, 320, function (c, w, h) {
        c.fillStyle = '#211832';
        c.fillRect(0, 0, w, h);
        // วอลเปเปอร์ลายทาง + จุดลายดอก
        for (let x = 0; x < w; x += 16) {
          c.fillStyle = '#271c3b';
          c.fillRect(x, 0, 8, h);
        }
        c.fillStyle = 'rgba(160,120,210,0.08)';
        for (let y = 14; y < h - 60; y += 28) {
          for (let x = (y / 28 % 2) * 16 + 4; x < w; x += 32) {
            c.fillRect(x, y, 4, 4); c.fillRect(x - 2, y + 2, 8, 1);
          }
        }
        for (let i = 0; i < 4; i++) {
          const x = i * 256 + 128;
          // หน้าต่างโค้ง + พระจันทร์
          c.fillStyle = '#10152e';
          c.beginPath();
          c.moveTo(x - 32, 200); c.lineTo(x - 32, 116); c.arc(x, 116, 32, Math.PI, 0); c.lineTo(x + 32, 200);
          c.closePath(); c.fill();
          const gl = c.createLinearGradient(x, 84, x, 200);
          gl.addColorStop(0, 'rgba(120,110,220,0.45)');
          gl.addColorStop(1, 'rgba(60,50,140,0.12)');
          c.fillStyle = gl; c.fill();
          c.strokeStyle = '#4a3a5e'; c.lineWidth = 5; c.stroke();
          c.fillStyle = 'rgba(255,236,190,0.18)';
          ellipse(c, x + 8, 116, 17, 17); c.fill();
          c.fillStyle = '#ffeec2';
          ellipse(c, x + 8, 116, 11, 11); c.fill();
          c.fillStyle = 'rgba(200,170,120,0.5)';
          ellipse(c, x + 5, 113, 2.5, 2.5); c.fill();
          ellipse(c, x + 11, 120, 1.8, 1.8); c.fill();
          c.fillStyle = '#211832';
          c.fillRect(x - 1.5, 84, 3, 116);
          c.fillRect(x - 32, 150, 64, 3);
          // ม่านขาด ๆ สองข้าง
          c.fillStyle = '#4a1f3c';
          c.beginPath(); c.moveTo(x - 42, 78); c.lineTo(x - 22, 78); c.lineTo(x - 26, 160); c.lineTo(x - 32, 150); c.lineTo(x - 36, 168); c.lineTo(x - 42, 160); c.closePath(); c.fill();
          c.beginPath(); c.moveTo(x + 22, 78); c.lineTo(x + 42, 78); c.lineTo(x + 42, 156); c.lineTo(x + 36, 168); c.lineTo(x + 30, 150); c.lineTo(x + 26, 160); c.closePath(); c.fill();
          c.fillStyle = '#5c4d72';
          c.fillRect(x - 46, 74, 92, 5);
          c.fillStyle = '#4a3a5e';
          c.fillRect(x - 36, 200, 72, 5);
          // กรอบรูปเก่าระหว่างหน้าต่าง
          const fx = i * 256;
          c.fillStyle = '#6b5226';
          c.fillRect(fx - 22, 104, 44, 54);
          c.fillStyle = '#2b2236';
          c.fillRect(fx - 17, 109, 34, 44);
          c.fillStyle = '#3e3150';
          ellipse(c, fx, 126, 8, 9); c.fill();
          c.fillRect(fx - 12, 136, 24, 17);
          c.fillStyle = '#9fffc8';
          c.fillRect(fx - 4, 124, 2, 2); c.fillRect(fx + 2, 124, 2, 2);
        }
        // ผนังไม้ช่วงล่าง (wainscot)
        c.fillStyle = '#2a1a22';
        c.fillRect(0, h - 70, w, 70);
        c.fillStyle = '#3a2630';
        c.fillRect(0, h - 70, w, 4);
        for (let x = 8; x < w; x += 64) {
          c.strokeStyle = '#1e1218'; c.lineWidth = 2;
          c.strokeRect(x, h - 56, 48, 40);
        }
      }),
      near: mk(900, 260, function (c, w, h) {
        const r = rng(91);
        for (let i = 0; i < 3; i++) {
          const x = (i + 0.5) * (w / 3);
          // เสาไม้แกะสลัก
          c.fillStyle = '#140d1c';
          c.fillRect(x - 18, 0, 36, h);
          c.fillStyle = '#21162c';
          c.fillRect(x - 18, 0, 5, h);
          for (let y = 30; y < h; y += 46) {
            c.fillStyle = '#2c2038';
            c.fillRect(x - 20, y, 40, 4);
          }
          // ใยแมงมุมมุมเสา
          c.strokeStyle = 'rgba(220,210,240,0.22)'; c.lineWidth = 1;
          const wx = x + 18;
          for (let k = 0; k < 4; k++) {
            c.beginPath(); c.moveTo(wx, 0); c.lineTo(wx + 34 * Math.cos(k * 0.45), 34 * Math.sin(k * 0.45)); c.stroke();
          }
          for (let k = 1; k <= 3; k++) {
            c.beginPath(); c.arc(wx, 0, k * 10, 0, Math.PI / 2 * 0.95); c.stroke();
          }
          // โคมระย้าห้อยระหว่างเสา
          const lx = x + w / 6 + (r() - 0.5) * 30;
          c.strokeStyle = '#140d1c'; c.lineWidth = 2;
          c.beginPath(); c.moveTo(lx, 0); c.lineTo(lx, 40); c.stroke();
          c.fillStyle = '#140d1c';
          c.fillRect(lx - 16, 40, 32, 4);
          c.fillRect(lx - 16, 30, 3, 12); c.fillRect(lx + 13, 30, 3, 12); c.fillRect(lx - 1.5, 28, 3, 14);
          c.fillStyle = 'rgba(255,200,120,0.55)';
          ellipse(c, lx - 14.5, 27, 1.6, 2.6); c.fill();
          ellipse(c, lx + 14.5, 27, 1.6, 2.6); c.fill();
          ellipse(c, lx, 25, 1.6, 2.6); c.fill();
        }
        c.fillStyle = '#140e1e';
        c.fillRect(0, h - 24, w, 24);
      })
    };
    layers.far.fill = '#2a1a22';
    layers.near.fill = '#140e1e';
    return layers;
  };

  /** ท้องฟ้า (เห็นไกล ๆ เหนือฉากหลัง): ดวงดาวจาง + หมอกผีลอยช้า ๆ */
  Renderer.prototype.drawHauntedSky = function (time) {
    const ctx = this.ctx, vw = this.viewW, vh = this.viewH;
    for (let i = 0; i < this.clouds.length; i++) {
      const cl = this.clouds[i];
      let x = (cl.x - this.cx * 0.06 + time * cl.v * 0.6) % 2400;
      if (x < 0) x += 2400;
      x -= 200;
      if (x > vw + 80) continue;
      const y = (cl.y + Math.sin(time * 0.4 + i) * 10) % vh;
      ctx.fillStyle = 'rgba(150,255,200,' + (0.04 + 0.02 * Math.sin(time * 0.8 + i)).toFixed(3) + ')';
      ellipse(ctx, x, y, 46 * cl.s, 9 * cl.s); ctx.fill();
      ctx.fillStyle = 'rgba(230,220,255,' + (0.25 + 0.2 * Math.sin(time * 1.7 + i * 2)).toFixed(3) + ')';
      ctx.fillRect((x * 1.7 + 60) % (vw + 40), (cl.y * 0.6) % vh, 1.5, 1.5);
    }
  };

  // ── ของตกแต่ง ─────────────────────────────────────────────────
  /** เลือกของตกแต่งบนพื้น (เรียกจาก setLevel) r = 0..99 คงที่ต่อช่อง */
  Renderer.prototype.hauntedDecorAt = function (decor, x, y, r, flat, room, busy) {
    if (r < 9 && flat && room >= 4 && !busy) decor.push({ k: 'candelabra', x: x, y: y, back: true });
    else if (r < 16 && flat && room >= 4) decor.push({ k: 'portrait', x: x, y: y, back: true, v: r % 3 });
    else if (r < 21 && room >= 4) decor.push({ k: 'bat', x: x, y: y, back: true, ph: r });
    else if (r < 27) decor.push({ k: 'jacklamp', x: x - 6 + (r % 12), y: y, back: true });
    else if (r < 38) decor.push({ k: 'candle', x: x - 8 + (r % 16), y: y, s: 0.8 + (r % 3) * 0.15 });
  };

  /** ใยแมงมุมตามมุมเพดานด้านใน (ช่องว่างที่มีเพดานทึบและผนังข้างใดข้างหนึ่ง) เรียกจาก setLevel */
  Renderer.prototype.hauntedCeilingDecor = function (decor, lv) {
    const W = CQ.World;
    const wall = function (x, y) { const t = W.tileAt(lv, x, y); return t === TILE.GROUND || t === TILE.BRICK; };
    for (let ty = 1; ty < lv.h - 1; ty++) {
      for (let tx = 1; tx < lv.w - 1; tx++) {
        if (W.tileAt(lv, tx, ty) !== TILE.EMPTY || !wall(tx, ty - 1)) continue;
        const l = wall(tx - 1, ty), r = wall(tx + 1, ty);
        if (l === r || hash(tx + 101, ty + 37) % 100 >= 60) continue;
        decor.push({ k: 'cobweb', x: l ? tx * T : (tx + 1) * T, y: ty * T, dir: l ? 1 : -1, r: 18 + hash(tx, ty + 5) % 9, ph: hash(tx + 3, ty) % 628 / 100, back: true });
      }
    }
  };

  /** ใยแมงมุมไหวช้า ๆ: เส้นรัศมียึดมุม ปลายเส้นแกว่ง วงใยหย่อนตามลม + แมงมุมห้อยขึ้นลง */
  function cobweb(ctx, d, time) {
    const R = d.r, sw = Math.sin(time * 1.3 + d.ph) * 1.8 + Math.sin(time * 3.1 + d.ph * 2) * 0.6;
    const sag = 0.82 + 0.06 * Math.sin(time * 1.7 + d.ph);
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.scale(d.dir, 1);
    ctx.strokeStyle = 'rgba(220,210,240,0.3)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    // จุดบนเส้นรัศมี i ที่ระยะ f (0..1) — ยิ่งไกลมุมและยิ่งต่ำยิ่งแกว่งมาก
    const A0 = 0.08, DA = (Math.PI / 2 - 0.16) / 3;
    for (let i = 0; i < 4; i++) {
      const a = A0 + i * DA;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * R + sw * Math.sin(a), Math.sin(a) * R);
    }
    for (let ring = 1; ring <= 3; ring++) {
      const f = ring / 3.3;
      for (let i = 0; i < 3; i++) {
        const a = A0 + i * DA, b = a + DA, m = a + DA / 2;
        const ax = Math.cos(a) * R * f + sw * f * Math.sin(a), ay = Math.sin(a) * R * f;
        const bx = Math.cos(b) * R * f + sw * f * Math.sin(b), by = Math.sin(b) * R * f;
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(Math.cos(m) * R * f * sag + sw * f * Math.sin(m), Math.sin(m) * R * f * sag, bx, by);
      }
    }
    // เส้นใยห้อยแมงมุม
    const hx = R * 0.55, hy = R * 0.75 + Math.sin(time * 0.8 + d.ph) * 4;
    ctx.moveTo(hx, 0);
    ctx.lineTo(hx + sw * 0.8, hy);
    ctx.stroke();
    ctx.fillStyle = '#120b1a';
    ellipse(ctx, hx + sw * 0.8, hy + 1.5, 1.8, 1.6); ctx.fill();
    ctx.restore();
  }

  /** ฝุ่นละอองลอยในแสงเทียน (คำนวณจากเวลาล้วน ๆ ไม่มีสถานะ) */
  function motes(ctx, x, y, time, seed) {
    ctx.fillStyle = '#ffe6b4';
    for (let i = 0; i < 3; i++) {
      const ph = (time * 0.11 + i / 3 + seed * 0.0137) % 1;
      ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.55;
      ctx.fillRect(x + Math.sin(time * 0.9 + i * 2.1 + seed) * 9 * (0.4 + ph), y - 4 - ph * 28, 1.2, 1.2);
    }
    ctx.globalAlpha = 1;
  }

  function flame(ctx, x, y, s, time, seed) {
    const fl = Math.sin(time * 12 + seed) * 0.8 + Math.sin(time * 7.1 + seed * 0.3) * 0.5;
    // เปลวกะพริบ: แสงรอบเปลวและความสูงเปลวแกว่งเล็กน้อย (แสงบนแผนที่ความมืดยังคงที่)
    const fk = 0.5 + 0.5 * Math.sin(time * 17 + seed * 1.3) * Math.sin(time * 5.3 + seed);
    const hs = s * (0.92 + 0.16 * fk);
    ctx.globalAlpha = 0.6 + 0.6 * fk;
    ctx.fillStyle = 'rgba(255,190,110,0.18)';
    ellipse(ctx, x, y - 3 * s, 7 * s, 7 * s); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ff9a2a';
    ctx.beginPath();
    ctx.moveTo(x - 2.2 * s, y); ctx.quadraticCurveTo(x - 2 * s + fl * 0.4, y - 4 * hs, x + fl * 0.5, y - 7 * hs - fl * 0.4);
    ctx.quadraticCurveTo(x + 2.4 * s + fl * 0.3, y - 3.5 * hs, x + 2.2 * s, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe9a0';
    ellipse(ctx, x + fl * 0.2, y - 2 * hs, 1 * s, 1.8 * hs); ctx.fill();
  }

  Renderer.prototype.drawHauntedDecor = function (d, time) {
    const ctx = this.ctx;
    const decor = this.hauntedImage('decor');
    if (decor && ['candle', 'portrait', 'jacklamp', 'cobweb', 'bat'].includes(d.k)) {
      let cell, x, y, w, h;
      if (d.k === 'candle') { cell = Math.floor(time * 8 + d.x) % 3; w = 22; h = 28; x = d.x - w / 2; y = d.y - h; }
      else if (d.k === 'portrait') { cell = 5; w = 36; h = 48; x = d.x - w / 2; y = d.y - 98; }
      else if (d.k === 'jacklamp') { cell = 6; w = 22; h = 24; x = d.x - w / 2; y = d.y - h; }
      else if (d.k === 'cobweb') { cell = d.dir < 0 ? 4 : 3; w = h = d.r * 1.3; x = d.dir < 0 ? d.x - w : d.x; y = d.y; }
      else { cell = 7 + Math.floor(time * 7 + d.ph) % 2; w = 40; h = 28; x = d.x - w / 2; y = d.y - h; }
      if (d.k === 'cobweb') {
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(Math.sin(time * 1.3 + d.ph) * 0.08);
        sheetCell(ctx, decor, cell, 64, d.dir < 0 ? -w : 0, 0, w, h);
        ctx.restore();
      } else sheetCell(ctx, decor, cell, 64, x, y, w, h);
      return;
    }
    switch (d.k) {
      case 'candle': {
        const s = d.s;
        ctx.fillStyle = '#e8e0cf';
        ctx.fillRect(d.x - 2 * s, d.y - 9 * s, 4 * s, 9 * s);
        ctx.fillStyle = '#c9bfa8';
        ctx.fillRect(d.x + 0.5 * s, d.y - 9 * s, 1.5 * s, 9 * s);
        ctx.fillStyle = '#e8e0cf';
        ellipse(ctx, d.x - 1.5 * s, d.y - 6 * s, 0.9 * s, 1.6 * s); ctx.fill(); // หยดเทียน
        flame(ctx, d.x, d.y - 9 * s, s, time, d.x);
        motes(ctx, d.x, d.y - 12 * s, time, d.x);
        break;
      }
      case 'candelabra': {
        // เชิงเทียนสูง 3 กิ่ง
        ctx.fillStyle = '#3a3048';
        ctx.fillRect(d.x - 7, d.y - 3, 14, 3);
        ctx.fillRect(d.x - 1.5, d.y - 46, 3, 44);
        ctx.fillRect(d.x - 14, d.y - 46, 28, 3);
        ctx.fillRect(d.x - 14, d.y - 52, 3, 8); ctx.fillRect(d.x + 11, d.y - 52, 3, 8);
        ctx.fillStyle = '#5c4d72';
        ctx.fillRect(d.x - 1.5, d.y - 46, 1, 44);
        ctx.fillStyle = '#e8e0cf';
        ctx.fillRect(d.x - 14.5, d.y - 60, 4, 8); ctx.fillRect(d.x + 10.5, d.y - 60, 4, 8); ctx.fillRect(d.x - 2, d.y - 56, 4, 10);
        flame(ctx, d.x - 12.5, d.y - 60, 1, time, d.x);
        flame(ctx, d.x + 12.5, d.y - 60, 1, time, d.x + 3);
        flame(ctx, d.x, d.y - 56, 1.1, time, d.x + 7);
        motes(ctx, d.x, d.y - 62, time, d.x);
        break;
      }
      case 'portrait': {
        // กรอบรูปเก่าเอียงนิด ๆ บนผนัง ตาในรูปมองตาม (กะพริบเขียวจาง ๆ)
        ctx.save();
        ctx.translate(d.x, d.y - 74);
        ctx.rotate((d.v - 1) * 0.05);
        ctx.fillStyle = '#4a3618';
        ctx.fillRect(-15, -19, 30, 38);
        ctx.fillStyle = '#8a6a2c';
        ctx.fillRect(-14, -18, 28, 2); ctx.fillRect(-14, -18, 2, 36);
        ctx.fillStyle = '#251c30';
        ctx.fillRect(-11, -15, 22, 30);
        ctx.fillStyle = '#3c2f4e';
        ellipse(ctx, 0, -3, 6, 7); ctx.fill();
        ctx.fillRect(-8, 5, 16, 10);
        const blink = Math.sin(time * 0.9 + d.x) > 0.96;
        ctx.fillStyle = blink ? 'rgba(125,255,176,0.2)' : 'rgba(125,255,176,0.75)';
        ctx.fillRect(-3.5, -4, 2, 1.5); ctx.fillRect(1.5, -4, 2, 1.5);
        ctx.restore();
        break;
      }
      case 'jacklamp': {
        // โคมฟักทองตกแต่ง (เล็ก นิ่ง เรืองแสงอุ่น ๆ ไม่ใช่ศัตรู)
        const glow = 0.25 + 0.08 * Math.sin(time * 5 + d.x);
        ctx.fillStyle = 'rgba(255,170,60,' + glow.toFixed(3) + ')';
        ellipse(ctx, d.x, d.y - 5, 11, 8); ctx.fill();
        ctx.fillStyle = '#8a3d0e';
        ellipse(ctx, d.x, d.y - 4.5, 6.5, 4.5); ctx.fill();
        ctx.fillStyle = '#c45a14';
        ellipse(ctx, d.x, d.y - 4.5, 3.5, 4.2); ctx.fill();
        ctx.fillStyle = '#ffd36a';
        ctx.fillRect(d.x - 3, d.y - 6, 2, 1.5); ctx.fillRect(d.x + 1, d.y - 6, 2, 1.5);
        ctx.fillRect(d.x - 2.5, d.y - 3, 5, 1);
        ctx.fillStyle = '#3f5a2a';
        ctx.fillRect(d.x - 0.7, d.y - 10.5, 1.4, 2.5);
        motes(ctx, d.x, d.y - 8, time, d.x);
        break;
      }
      case 'cobweb':
        cobweb(ctx, d, time);
        break;
      case 'bat': {
        // ค้างคาวบินวนช้า ๆ ไกล ๆ (ฉากหลัง)
        const t = time * 0.7 + d.ph;
        const bx = d.x + Math.sin(t) * 26, by = d.y - 104 + Math.sin(t * 2.1) * 8;
        const flap = Math.sin(time * 14 + d.ph) > 0;
        ctx.fillStyle = '#120b1a';
        ellipse(ctx, bx, by, 3, 2.4); ctx.fill();
        ctx.beginPath();
        if (flap) {
          ctx.moveTo(bx - 2, by); ctx.lineTo(bx - 9, by - 5); ctx.lineTo(bx - 7, by + 1); ctx.lineTo(bx - 4, by + 1);
          ctx.moveTo(bx + 2, by); ctx.lineTo(bx + 9, by - 5); ctx.lineTo(bx + 7, by + 1); ctx.lineTo(bx + 4, by + 1);
        } else {
          ctx.moveTo(bx - 2, by); ctx.lineTo(bx - 9, by + 4); ctx.lineTo(bx - 5, by + 2);
          ctx.moveTo(bx + 2, by); ctx.lineTo(bx + 9, by + 4); ctx.lineTo(bx + 5, by + 2);
        }
        ctx.fill();
        ctx.fillStyle = '#ff6a6a';
        ctx.fillRect(bx - 1.5, by - 1, 1, 1); ctx.fillRect(bx + 0.5, by - 1, 1, 1);
        break;
      }
    }
  };

  // ── แพลตฟอร์มเลื่อน + รางแนวตั้ง ──────────────────────────────
  Renderer.prototype.drawHauntedPlatform = function (pl) {
    const ctx = this.ctx;
    const art = this.hauntedImage('platform');
    if (art) {
      ctx.drawImage(art, 0, 0, 192, 64, pl.x, pl.y - 8, pl.w, pl.h + 12);
      return;
    }
    ctx.fillStyle = '#2e1c14';
    rr(ctx, pl.x, pl.y, pl.w, pl.h, 4); ctx.fill();
    ctx.fillStyle = '#5a3b2a';
    rr(ctx, pl.x + 2, pl.y + 1, pl.w - 4, pl.h - 4, 3); ctx.fill();
    ctx.fillStyle = '#7a5640';
    ctx.fillRect(pl.x + 5, pl.y + 2, pl.w - 10, 2);
    ctx.fillStyle = 'rgba(20,10,6,0.5)';
    ctx.fillRect(pl.x + pl.w / 3, pl.y + 2, 1, pl.h - 5);
    ctx.fillRect(pl.x + pl.w * 2 / 3, pl.y + 2, 1, pl.h - 5);
    ctx.fillStyle = '#4a3a5e';
    rr(ctx, pl.x, pl.y, 10, pl.h, 3); ctx.fill();
    rr(ctx, pl.x + pl.w - 10, pl.y, 10, pl.h, 3); ctx.fill();
    ctx.fillStyle = '#b9aed0';
    ellipse(ctx, pl.x + 5, pl.y + 7, 1.6, 1.6); ctx.fill();
    ellipse(ctx, pl.x + pl.w - 5, pl.y + 7, 1.6, 1.6); ctx.fill();
    if (pl.axis === 'y') {
      // ห่วงเกาะราง (กลางแผ่น) บอกว่าแผ่นนี้เลื่อนขึ้นลง
      ctx.fillStyle = '#4a3a5e';
      rr(ctx, pl.x + pl.w / 2 - 6, pl.y - 4, 12, 6, 2); ctx.fill();
      ctx.fillStyle = '#7dffb0';
      ctx.fillRect(pl.x + pl.w / 2 - 1, pl.y - 2, 2, 2);
    }
  };

  /** รางแนวตั้งของแพลตฟอร์ม axis 'y' (x คงที่ เลื่อนระหว่าง minY..maxY) */
  Renderer.prototype.drawVTrack = function (pl) {
    const ctx = this.ctx;
    const x = pl.x + pl.w / 2;
    if (x + 20 < this.cx || x - 20 > this.cx + this.viewW) return;
    const ya = pl.minY + 2, yb = pl.maxY + pl.h - 2;
    const art = this.hauntedImage('platform');
    if (art) {
      for (let y = ya; y < yb; y += 32) ctx.drawImage(art, 192, 0, 64, 64, x - 8, y, 16, Math.min(32, yb - y));
      return;
    }
    ctx.fillStyle = 'rgba(20,12,30,0.55)';
    ctx.fillRect(x - 3, ya, 6, yb - ya);
    ctx.strokeStyle = 'rgba(170,150,210,0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(x, ya); ctx.lineTo(x, yb); ctx.stroke();
    ctx.setLineDash([]);
    [ya, yb].forEach(function (y) {
      ctx.fillStyle = '#2c2438';
      ellipse(ctx, x, y, 5, 5); ctx.fill();
      ctx.fillStyle = '#8c7aa6';
      ellipse(ctx, x, y, 2, 2); ctx.fill();
    });
  };

  // ── ฟักทองผี ──────────────────────────────────────────────────
  const PUMPKIN_PAL = {
    phop: { line: '#4a1d05', dark: '#c85a10', mid: '#f08a24', light: '#ffb455', stem: '#3f7a2a' },
    pfire: { line: '#3d1203', dark: '#a8400c', mid: '#e0661a', light: '#f39a3c', stem: '#4a3a20' }
  };
  const PUMPKIN_WHITE = { line: '#ffd9b0', dark: '#ffffff', mid: '#ffffff', light: '#ffffff', stem: '#ffffff' };

  /**
   * phop = ฟักทองกระโดด (ส้มสด ใบเขียว หน้าทะเล้น) / pfire = ฟักทองยิงไฟ (ส้มเข้ม เถาม้วน ตาเรืองเขียวจาง)
   * windT > 0 = ตาเรืองแสงเขียว อ้าปาก ตัวสั่น (เตือนก่อนยิง) / flash > 0 = กะพริบขาว / dead = แตกเป็นสองซีก
   */
  Renderer.prototype.drawPumpkin = function (e, time) {
    const ctx = this.ctx;
    if (e.x + 50 < this.cx || e.x - 50 > this.cx + this.viewW) return;
    if (e.dead && e.deadT > 0.6) return;
    const fire = e.kind === 'pfire';
    const wind = fire && e.windT > 0 && !e.dead;
    const art = this.hauntedImage(fire ? 'fire' : 'hop');
    if (art && !e.dead && !(e.flash > 0)) {
      const cx = e.x + e.w / 2, by = e.y + e.h;
      const cell = fire ? (wind ? 1 + Math.floor(time * 8) % 2 : 0) : (!e.onGround ? 2 : e.pause < 0.2 ? 1 : 0);
      ctx.save();
      ctx.translate(cx, by);
      const breathe = fire && !wind ? 1 + Math.sin(time * 2.4 + e.x * 0.07) * 0.06 : 1;
      ctx.scale((e.face < 0 ? -1 : 1) * breathe, breathe);
      if (fire) ctx.drawImage(art, cell % 4 * 64, Math.floor(cell / 4) * 64, 64, 64, -21, -42, 42, 42);
      else sheetCell(ctx, art, cell, 64, -19, -38, 38, 38);
      ctx.restore();
      return;
    }
    const P = e.flash > 0 ? PUMPKIN_WHITE : PUMPKIN_PAL[e.kind];
    const w = e.w, h = e.h;
    let cx = e.x + w / 2;
    const by = e.y + h;
    if (wind) cx += Math.sin(time * 70) * 1.2;
    // ยืดหดตอนกระโดด / ย่อตัวก่อนกระโดด
    let sx = 1, sy = 1;
    if (!fire && !e.dead) {
      if (!e.onGround) { const k = Math.min(0.12, Math.abs(e.vy) / 4000); sx = 1 - k; sy = 1 + k; }
      else if (e.pause < 0.2) { sx = 1.1; sy = 0.88; }
    } else if (wind) { sx = 1.04; sy = 0.97; }
    // ฟักทองนิ่ง ๆ "หายใจ": พองยุบช้า ๆ (ไม่ทับจังหวะเตือน/ย่อตัวก่อนกระโดด)
    if (!e.dead && !wind && sx === 1 && sy === 1) {
      const b = Math.sin(time * 2.4 + e.x * 0.07) * 0.035;
      sx = 1 + b; sy = 1 + b * 0.6;
    }
    ctx.save();
    if (e.dead && e.knock) {
      const t = e.deadT;
      ctx.globalAlpha = Math.max(0, 1 - t / 0.6);
      ctx.translate(cx + e.knock * 150 * t, by - h / 2 - 240 * t + 800 * t * t);
      ctx.rotate(e.knock * t * 10);
      ctx.translate(0, h / 2);
    } else {
      ctx.translate(cx, by);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ellipse(ctx, 0, 0, w * 0.5, 2.6); ctx.fill();
    }
    if (e.dead && !e.knock) {
      // แตกเป็นสองซีกแยกออกข้าง จางหายใน 0.6 วินาที
      const k = e.deadT / 0.6;
      ctx.globalAlpha = Math.max(0, 1 - k);
      [-1, 1].forEach(function (side) {
        ctx.save();
        ctx.translate(side * k * 10, 0);
        ctx.rotate(side * k * 0.8);
        ctx.beginPath();
        ctx.rect(side < 0 ? -w : 0, -h - 6, w, h + 6);
        ctx.clip();
        bodyShape(ctx, P, w, h);
        ctx.restore();
      });
      ctx.restore();
      return;
    }
    ctx.scale(sx, sy);
    bodyShape(ctx, P, w, h);
    stem(ctx, P, h, fire, e.t || 0);
    face(ctx, e, P, w, h, fire, wind, e.flash > 0);
    ctx.restore();
    if (wind) {
      // ประกายไฟผีรอบตัวตอนเตือน (k: 0 → 1 ตลอดช่วงเตือน WINDUP ของ js/pumpkin.js)
      const k = 1 - e.windT / CQ.Pumpkin.PUMPKIN.FIRE.WINDUP;
      ctx.fillStyle = 'rgba(125,255,176,' + (0.15 + 0.25 * k).toFixed(3) + ')';
      ellipse(ctx, cx + (e.face || 1) * w * 0.45, by - h * 0.45, 4 + k * 4, 4 + k * 4); ctx.fill();
    }
  };

  function bodyShape(ctx, P, w, h) {
    const rx = w / 2, ry = h / 2, cy = -ry;
    // กลีบข้างเข้ม + กลีบกลางสว่าง (เงา 3 ระดับ) แล้วตัดเส้นขอบเข้ม
    ctx.fillStyle = P.line;
    ellipse(ctx, 0, cy, rx + 1, ry + 1); ctx.fill();
    ctx.fillStyle = P.dark;
    ellipse(ctx, 0, cy, rx, ry); ctx.fill();
    ctx.fillStyle = P.mid;
    ellipse(ctx, -rx * 0.3, cy, rx * 0.55, ry * 0.95); ctx.fill();
    ellipse(ctx, rx * 0.3, cy, rx * 0.55, ry * 0.95); ctx.fill();
    ctx.fillStyle = P.light;
    ellipse(ctx, 0, cy, rx * 0.32, ry * 0.95); ctx.fill();
    ctx.strokeStyle = P.line; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.3, cy - ry * 0.9); ctx.quadraticCurveTo(-rx * 0.62, cy, -rx * 0.3, cy + ry * 0.9);
    ctx.moveTo(rx * 0.3, cy - ry * 0.9); ctx.quadraticCurveTo(rx * 0.62, cy, rx * 0.3, cy + ry * 0.9);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ellipse(ctx, -rx * 0.55, cy - ry * 0.45, 2, 3); ctx.fill();
  }

  function stem(ctx, P, h, fire, t) {
    ctx.fillStyle = P.stem;
    ctx.fillRect(-1.6, -h - 4, 3.2, 5);
    ctx.strokeStyle = P.stem; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
    if (fire) {
      // เถาม้วน
      ctx.beginPath(); ctx.moveTo(1, -h - 2); ctx.quadraticCurveTo(7, -h - 6, 6, -h - 1); ctx.quadraticCurveTo(5, -h + 1, 3.5, -h - 1); ctx.stroke();
    } else {
      // ใบไม้ไหว
      const a = Math.sin(t * 4) * 0.2;
      ctx.save(); ctx.translate(1.5, -h - 2); ctx.rotate(-0.5 + a);
      ctx.fillStyle = P === PUMPKIN_WHITE ? '#ffffff' : '#5fae3e';
      ellipse(ctx, 3.5, 0, 3.5, 1.8); ctx.fill();
      ctx.restore();
    }
  }

  function face(ctx, e, P, w, h, fire, wind, white) {
    const f = e.face < 0 ? -1 : 1;
    const fx = f * 2.5, ey = -h * 0.6;
    const ink = white ? '#ffd9b0' : P.line;
    // ตา: สามเหลี่ยม
    [-1, 1].forEach(function (s) {
      const x = fx + s * 4.5;
      if (wind) {
        ctx.fillStyle = 'rgba(125,255,176,0.45)';
        ellipse(ctx, x, ey + 1, 4.5, 4.5); ctx.fill();
      }
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.moveTo(x - 3, ey + 3); ctx.lineTo(x, ey - 2.5); ctx.lineTo(x + 3, ey + 3); ctx.closePath(); ctx.fill();
      if (white) return;
      ctx.fillStyle = wind ? '#7dffb0' : fire ? '#2f8f5a' : '#ffcf5a';
      if (wind) { ctx.beginPath(); ctx.moveTo(x - 2, ey + 2.4); ctx.lineTo(x, ey - 1.2); ctx.lineTo(x + 2, ey + 2.4); ctx.closePath(); ctx.fill(); }
      else ctx.fillRect(x - 0.6 + f * 0.6, ey + 0.6, 1.2, 1.4);
    });
    // ปาก
    const my = -h * 0.28;
    if (wind) {
      ctx.fillStyle = ink;
      ellipse(ctx, fx, my, 5, 3.6); ctx.fill();
      ctx.fillStyle = '#c9ffe4';
      ellipse(ctx, fx, my + 0.4, 3, 2); ctx.fill();
      return;
    }
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(fx - 6, my - 1.5);
    ctx.quadraticCurveTo(fx, my + 4.5, fx + 6, my - 1.5);
    ctx.lineTo(fx + 3.5, my - 0.5); ctx.lineTo(fx + 2, my + 0.8); ctx.lineTo(fx, my - 0.5);
    ctx.lineTo(fx - 2, my + 0.8); ctx.lineTo(fx - 3.5, my - 0.5);
    ctx.closePath(); ctx.fill();
    if (!fire && !white) {
      // phop ทะเล้น: แลบลิ้น
      ctx.fillStyle = '#ff6a8a';
      ellipse(ctx, fx + f * 2.2, my + 2.2, 1.6, 1.3); ctx.fill();
    }
  }

  // ── บอสราชาฟักทอง (ชีตภาพ + ภาพสำรองวาดด้วยโค้ด) ─────────────────
  // พิกัดในตัว: (0,0) = กึ่งกลางเท้า หันขวา ตัวกว้าง ~88 สูง ~80 ยอดมงกุฎ ~ -106 โล่รัศมี 60 ศูนย์กลาง (0,-56)
  const KING_PAL = {
    normal: { line: '#3d1203', dark: '#b4490c', mid: '#ee8420', light: '#ffae4a' },
    angry: { line: '#350303', dark: '#8e100c', mid: '#d22c18', light: '#ff5a34' },
    white: { line: '#e0d0ea', dark: '#ffffff', mid: '#ffffff', light: '#ffffff' }
  };
  const KING_CAPE = {
    normal: { line: '#160828', dark: '#3a1864', mid: '#5c2a98', light: '#8a50d0', trim: '#ffc93a' },
    white: { line: '#e0d0ea', dark: '#f4eefa', mid: '#ffffff', light: '#ffffff', trim: '#e0d0ea' }
  };
  const KING_SHIELD_Y = 56, KING_SHIELD_R = 60;

  /**
   * ท่าจาก state ของ js/pumpkin-king.js
   * still = วินาทีที่บอสหยุดเดินมาแล้ว (ดู kingStill) หักจากเวลาค้างภาพ ท่าชั่วขณะจึงจบเองแม้เกมไม่เดินบอส
   */
  function kingPose(k, still) {
    const past = still || 0;
    if (k.dead) return 'dead';
    if (k.winceT - past > CQ.PumpkinKing.KING.WINCE_GAP) return 'hit';
    if (k.stunT > 0) return 'stun';
    if (k.landT - past > 0) return 'slam';
    if (k.act === 'air') return 'air';
    if (k.act === 'windSlam') return 'crouch';
    if (k.act === 'windFire') return 'warn';
    if (k.act === 'windCall') return 'call';
    if (k.spitT - past > 0) return 'spit';
    if (k.state === 'sleep') return 'sleep';
    return 'idle';
  }
  Renderer.prototype.kingPose = kingPose; // ให้ QA ตรวจท่าจาก state ที่ stepKing สร้างจริง

  /** บอสหยุดเดินมากี่วินาทีแล้ว: ตอนผู้เล่นพลาดหรือหยุดเกม stepKing ไม่ถูกเรียก (k.t ค้าง) แต่เวลาวาดยังเดิน */
  Renderer.prototype.kingStill = function (k, time) {
    if (this.stillKing !== k || this.stillT !== k.t) { this.stillKing = k; this.stillT = k.t; this.stillAt = time; }
    return Math.max(0, time - this.stillAt);
  };

  // ── ชีตบอสและโล่: ช่องละ 256 px วาดครึ่งขนาด จุด (128,240) ของช่องอยู่กลางฐานบอส ──
  const KING_CELL = 256;
  const KING_IDLE = [0, 1, 0, 2]; // ผ่านช่องกลางทุกครั้ง หายใจขึ้นลงไม่กระตุก

  /** ช่องในชีตบอสของแต่ละท่า */
  function kingCell(pose, k, time) {
    switch (pose) {
      case 'dead': return k.act === 'air' || k.deadT < 0.3 ? 13 : k.deadT < 0.7 ? 14 : 15; // ยุบเมื่อถึงพื้นแล้ว
      case 'hit': return 12;
      case 'stun': return 10 + Math.floor(time * 4) % 2;
      case 'slam': return 9;
      case 'air': return 8;
      case 'crouch': return 7;
      case 'warn': return k.actT > CQ.PumpkinKing.KING.WIND_FIRE / 2 ? 4 : 5;
      case 'call': return 4; // ไม่ใช้ช่องแก้มเรืองแสง ให้ต่างจากท่าพ่นไฟ
      case 'spit': return 6;
      case 'sleep': return 3;
      default: return KING_IDLE[Math.floor(time * 4) % 4];
    }
  }

  // สีย้อมทับชีตทั้งแผ่น [โหมดผสม, สี]: โกรธ = ตัวแดงแต่ตาเขียวและมงกุฎทองยังสว่าง / โดนยิง = ฟอกขาว
  const KING_TINT = { angry: ['color-burn', '#ffb0a0'], white: ['source-over', 'rgba(255,255,255,0.7)'] };

  /** ชีตบอสที่ย้อมสีแล้ว ย้อมครั้งเดียวแล้วแคชรวมกับสไปรต์อื่น (ไม่อ่านพิกเซล จึงใช้กับ file:// ได้) */
  Renderer.prototype.kingSheet = function (art, tint) {
    const key = 'hart_king_' + tint;
    let cv = this.sprites[key];
    if (!cv) {
      cv = this.sprites[key] = document.createElement('canvas');
      cv.width = art.naturalWidth; cv.height = art.naturalHeight;
      const c = cv.getContext('2d');
      c.drawImage(art, 0, 0);
      c.globalCompositeOperation = KING_TINT[tint][0];
      c.fillStyle = KING_TINT[tint][1];
      c.fillRect(0, 0, cv.width, cv.height);
      c.globalCompositeOperation = 'destination-in'; // คืนพื้นโปร่ง
      c.drawImage(art, 0, 0);
    }
    return cv;
  };

  /** วาดช่องของชีตบอสหรือโล่ โดยจุดยึดอยู่ที่ (0,0) */
  function kingSprite(c, sheet, cell) {
    c.drawImage(sheet, cell % 4 * KING_CELL, Math.floor(cell / 4) * KING_CELL, KING_CELL, KING_CELL, -64, -120, 128, 128);
  }

  // ขอบของเถาในภาพที่ตัดมา เว้นผิวฟักทองและมงกุฎที่ติดมาทางโคนเถา
  const KING_VINE = [-34, -32, 8, -32, 8, -6, 3, -6, 3, 0.5, -10, 0.5, -10, -2.5, -19, -2.5, -19, 8, -34, 8];

  /** ท่าเรียกฟักทอง: เถาจากช่อง 4 ของชีต (ไม่ย้อมสี) โบกสองข้างหลังตัว ให้ต่างจากตอนเริ่มสูดลมพ่นไฟ */
  function kingArms(c, art, time) {
    for (let s = -1; s <= 1; s += 2) {
      c.save();
      c.scale(s, 1);
      c.translate(-30, -52); // โคนเถาอยู่หลังตัว
      c.rotate(-0.25 + Math.sin(time * 14 + s) * 0.15);
      poly(c, KING_VINE); c.clip();
      c.drawImage(art, 40, KING_CELL + 28, 84, 80, -34, -32, 42, 40);
      c.restore();
    }
  }

  /** ประกายไฟผีถูกสูดเข้าปากที่ (mx, my) ตอนเตือนก่อนพ่นไฟ */
  function kingSparks(ctx, time, mx, my) {
    ctx.fillStyle = '#c9ffe4';
    for (let i = 0; i < 6; i++) {
      const f = (time * 2 + i / 6) % 1, a = -1.4 + i * 0.4, d = 44 * (1 - f) + 12;
      ellipse(ctx, mx + Math.cos(a) * d, my + Math.sin(a) * d, 1.5 + f * 2.5, 1.5 + f * 2.5); ctx.fill();
    }
  }

  function poly(c, pts) {
    c.beginPath();
    c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath();
  }
  function paint(c, fill, line, width) {
    c.fillStyle = fill; c.fill();
    if (line) { c.strokeStyle = line; c.lineWidth = width || 2; c.stroke(); }
  }

  /** ผ้าคลุมสั้นสีม่วงขลิบทอง + ปกคอตั้ง lift = ชายผ้าปลิวขึ้น (0..1) */
  function kingCape(c, P, sy, lift, sway) {
    const top = -64 * sy, hem = -2 - lift * 30, out = lift * 6;
    const edge = [
      -63 - out + sway, hem, -52 + sway, hem - 8, -41 + sway, hem + 2, -28, hem - 8, -14, hem + 1,
      0, hem - 6, 14, hem + 1, 28, hem - 8, 39 + sway, hem + 2, 49 + sway, hem - 8, 59 + out + sway, hem
    ];
    c.beginPath();
    c.moveTo(-30, top);
    c.bezierCurveTo(-56, top + 4, -52, hem - 30, edge[0], edge[1]);
    for (let i = 2; i < edge.length; i += 2) c.lineTo(edge[i], edge[i + 1]);
    c.bezierCurveTo(50, hem - 30, 54, top + 4, 28, top);
    c.closePath();
    paint(c, P.mid, P.line, 2.5);
    poly(c, [-42, top + 20, -59 - out + sway, hem - 3, -50 + sway, hem - 9]); paint(c, P.dark);
    poly(c, [40, top + 20, 55 + out + sway, hem - 3, 47 + sway, hem - 9]); paint(c, P.dark);
    // ขลิบทองตามชายผ้า
    c.beginPath();
    c.moveTo(edge[0] + 2, edge[1] - 5);
    for (let i = 2; i < edge.length - 2; i += 2) c.lineTo(edge[i], edge[i + 1] - 5);
    c.lineTo(edge[edge.length - 2] - 2, hem - 5);
    c.lineJoin = 'round';
    c.strokeStyle = P.trim; c.lineWidth = 2.5; c.stroke();
    // ปกคอตั้ง
    poly(c, [-24, top + 4, -50, top - 13, -44, top + 22]); paint(c, P.light, P.line, 2);
    poly(c, [22, top + 4, 48, top - 13, 42, top + 22]); paint(c, P.light, P.line, 2);
  }

  /** ตัวฟักทองกลีบใหญ่ รัศมี rx, ry วางฐานที่ y = 0 */
  function kingBody(c, P, rx, ry) {
    const cy = -ry;
    ellipse(c, 0, cy, rx + 2, ry + 2); paint(c, P.line);
    ellipse(c, 0, cy, rx, ry); paint(c, P.dark);
    ellipse(c, -rx * 0.34, cy, rx * 0.56, ry * 0.97); paint(c, P.mid, P.line, 1.2);
    ellipse(c, rx * 0.34, cy, rx * 0.56, ry * 0.97); paint(c, P.mid, P.line, 1.2);
    ellipse(c, 2, cy, rx * 0.36, ry * 0.99); paint(c, P.light, P.line, 1.2);
    c.fillStyle = 'rgba(255,255,255,0.35)';
    ellipse(c, -rx * 0.58, cy - ry * 0.45, 4, 8); c.fill();
    ellipse(c, -4, cy - ry * 0.74, 5, 3); c.fill();
  }

  /** มงกุฎทอง ฐานกึ่งกลางที่ (0,0) */
  function kingCrown(c, white) {
    poly(c, [-21, 0, -25, -23, -12, -12, 0, -28, 12, -12, 25, -23, 21, 0]);
    paint(c, white ? '#ffffff' : '#ffc93a', '#4a2a02', 2.4);
    c.fillStyle = white ? '#ffffff' : '#b87a10';
    c.fillRect(-20, -6, 40, 5);
    c.fillStyle = white ? '#ffffff' : '#fff0a0';
    c.fillRect(-20, -7, 40, 1.5);
    [[-25, -23], [0, -28], [25, -23]].forEach(function (p) { ellipse(c, p[0], p[1], 3, 3); paint(c, '#fff0a0', '#4a2a02', 1.5); });
    ellipse(c, 0, -10, 3.6, 4.2); paint(c, white ? '#ffffff' : '#ff3b6a', '#4a2a02', 1.2);
    ellipse(c, -12, -4, 2.2, 2.2); paint(c, '#7dffb0');
    ellipse(c, 12, -4, 2.2, 2.2); paint(c, '#7dffb0');
  }

  /** ตาเรืองเขียว 2 ข้าง ที่ (x±15, y) */
  function kingEyes(c, kind, x, y, ink, time) {
    [-1, 1].forEach(function (s) {
      const ex = x + s * 15;
      c.lineCap = 'round'; c.lineJoin = 'round';
      if (kind === 'closed' || kind === 'happy' || kind === 'hurt' || kind === 'x' || kind === 'spiral') {
        c.beginPath();
        if (kind === 'closed') { c.moveTo(ex - 8, y - 1); c.quadraticCurveTo(ex, y + 6, ex + 8, y - 1); }
        else if (kind === 'happy') { c.moveTo(ex - 8, y + 4); c.lineTo(ex, y - 6); c.lineTo(ex + 8, y + 4); }
        else if (kind === 'hurt') { c.moveTo(ex + s * 7, y - 7); c.lineTo(ex - s * 5, y); c.lineTo(ex + s * 7, y + 7); }
        else if (kind === 'x') { c.moveTo(ex - 6, y - 6); c.lineTo(ex + 6, y + 6); c.moveTo(ex + 6, y - 6); c.lineTo(ex - 6, y + 6); }
        else {
          ellipse(c, ex, y, 10, 10); paint(c, ink);
          c.beginPath();
          for (let i = 0; i <= 28; i++) {
            const a = i * 0.5 + time * 9 * s, r = i * 0.3;
            if (i) c.lineTo(ex + Math.cos(a) * r, y + Math.sin(a) * r); else c.moveTo(ex, y);
          }
        }
        if (kind !== 'spiral') { c.strokeStyle = ink; c.lineWidth = 6; c.stroke(); }
        c.strokeStyle = kind === 'x' ? '#9fc8b0' : '#b8ffd6'; c.lineWidth = 2.4; c.stroke();
        return;
      }
      if (kind === 'wide') {
        ellipse(c, ex, y, 9, 10); paint(c, ink);
        ellipse(c, ex, y, 6.5, 7.5); paint(c, '#c9ffe4');
        ellipse(c, ex + 1.5, y, 2, 2.4); paint(c, ink);
        return;
      }
      const h = kind === 'squint' ? 0.55 : 1;
      poly(c, [ex - 10, y + 7 * h, ex, y - 10 * h, ex + 10, y + 7 * h]); paint(c, ink);
      poly(c, [ex - 6.5, y + 5 * h, ex, y - 6 * h, ex + 6.5, y + 5 * h]); paint(c, '#7dffb0');
      c.fillStyle = '#e8fff2';
      c.fillRect(ex - 1, y, 3, 3 * h);
    });
  }

  /** ปาก กึ่งกลาง (x, y) p = ความคืบหน้าของท่า */
  function kingMouth(c, kind, x, y, ink, p) {
    const glow = '#7dffb0';
    if (kind === 'grin' || kind === 'laugh') {
      const d = kind === 'laugh' ? 20 : 13;
      c.beginPath();
      c.moveTo(x - 23, y - 5);
      c.quadraticCurveTo(x, y + 3, x + 23, y - 5);
      c.quadraticCurveTo(x, y + d * 1.6, x - 23, y - 5);
      c.closePath();
      paint(c, glow, ink, 3.5);
      c.fillStyle = ink;
      poly(c, [x - 11, y - 2, x - 7, y + 5, x - 3, y - 1]); c.fill();
      poly(c, [x + 4, y - 1, x + 8, y + 5, x + 12, y - 2]); c.fill();
      if (kind === 'laugh') { ellipse(c, x, y + 11, 9, 4); paint(c, '#ff6a8a'); }
    } else if (kind === 'o') {
      const r = 5 + 7 * p;
      ellipse(c, x, y + 2, r, r * 0.9); paint(c, ink);
      ellipse(c, x, y + 2, r * 0.6, r * 0.55); paint(c, glow);
    } else if (kind === 'spit') {
      ellipse(c, x + 4, y + 2, 19, 15); paint(c, ink);
      ellipse(c, x + 6, y + 3, 13, 10); paint(c, glow);
      ellipse(c, x + 8, y + 3, 6, 5); paint(c, '#e8fff2');
    } else if (kind === 'clench') {
      poly(c, [x - 20, y - 4, x + 20, y - 4, x + 18, y + 7, x - 18, y + 7]); paint(c, glow, ink, 3.5);
      c.beginPath();
      c.moveTo(x - 19, y + 2);
      for (let i = 1; i <= 8; i++) c.lineTo(x - 19 + i * 4.75, y + (i % 2 ? -3 : 4));
      c.strokeStyle = ink; c.lineWidth = 2; c.stroke();
    } else {
      // wavy (มึน) / sleep
      c.beginPath();
      if (kind === 'wavy') {
        c.moveTo(x - 20, y);
        for (let i = 1; i <= 4; i++) c.quadraticCurveTo(x - 25 + i * 10, y + (i % 2 ? -7 : 7), x - 20 + i * 10, y);
      } else { c.moveTo(x - 9, y); c.quadraticCurveTo(x, y + 5, x + 9, y); }
      c.lineCap = 'round';
      c.strokeStyle = ink; c.lineWidth = 6; c.stroke();
      c.strokeStyle = kind === 'wavy' ? glow : '#5cbf88'; c.lineWidth = 2.4; c.stroke();
    }
  }

  /** แขนเถาวัลย์ชูขึ้น (ท่าเรียกฟักทอง) */
  function kingVines(c, time) {
    [-1, 1].forEach(function (s) {
      const w = Math.sin(time * 14 + s) * 4;
      c.beginPath();
      c.moveTo(s * 34, -40);
      c.quadraticCurveTo(s * 58, -46, s * 52 + w, -82);
      c.lineCap = 'round';
      c.strokeStyle = '#14240c'; c.lineWidth = 7; c.stroke();
      c.strokeStyle = '#5fae3e'; c.lineWidth = 3.5; c.stroke();
      ellipse(c, s * 52 + w, -84, 6, 6); paint(c, '#7ccf52', '#14240c', 2);
    });
  }

  /** ภาพสำรองของตัวบอส วาดด้วยโค้ด กึ่งกลางเท้าอยู่ที่ (0,0) หันขวา */
  function kingByCode(ctx, k, pose, time, white, angry) {
    const P = KING_PAL[white ? 'white' : angry ? 'angry' : 'normal'];
    const cape = KING_CAPE[white ? 'white' : 'normal'];
    const ink = white ? '#b8a8c8' : P.line;
    const breath = Math.sin(time * 3) * 0.015;
    // sx/sy = ยืดหด, lean = เอน, tilt = มงกุฎเอียง
    let sx = 1 - breath, sy = 1 + breath, lean = 0, lift = 0, tilt = -0.2, crownX = -3, crownDrop = 0;
    let eyes = 'open', mouth = 'grin', prog = 0;
    if (pose === 'sleep') { sx = 1.06 - breath; sy = 0.88 + breath * 2; tilt = -0.42; crownX = -12; crownDrop = 4; eyes = 'closed'; mouth = 'sleep'; }
    else if (pose === 'warn') {
      prog = Math.max(0, Math.min(1, 1 - k.actT / CQ.PumpkinKing.KING.WIND_FIRE));
      sx = 1.06 + 0.08 * prog; sy = 1.02; lean = -0.1; eyes = 'squint'; mouth = 'o';
    } else if (pose === 'call') { sy = 1.03; eyes = 'happy'; mouth = 'laugh'; tilt = -0.3 + Math.sin(time * 18) * 0.08; }
    else if (pose === 'spit') { sx = 0.97; sy = 1.02; lean = 0.16; tilt = -0.38; eyes = 'squint'; mouth = 'spit'; }
    else if (pose === 'crouch') { sx = 1.2; sy = 0.7; tilt = -0.08; eyes = 'squint'; mouth = 'clench'; }
    else if (pose === 'slam') { sx = 1.3; sy = 0.58; tilt = 0.1; crownDrop = 3; eyes = 'hurt'; mouth = 'wavy'; }
    else if (pose === 'air') { sx = 0.9; sy = 1.12; lift = 1; tilt = -0.32; crownDrop = -7; eyes = 'wide'; mouth = 'clench'; }
    else if (pose === 'stun') { lean = Math.sin(time * 5) * 0.1 - 0.06; sy = 0.95; tilt = 0.62; crownX = 14; crownDrop = 8; eyes = 'spiral'; mouth = 'wavy'; }
    else if (pose === 'hit') { sx = 1.08; sy = 0.92; lean = -0.14; tilt = -0.45; eyes = 'hurt'; mouth = 'o'; prog = 0.6; }
    else if (pose === 'dead') {
      const q = Math.max(0, Math.min(1, (k.deadT - 0.3) / 0.7));
      sx = 1 + 0.24 * q; sy = 1 - 0.42 * q; tilt = -0.2 + 1.5 * q; crownX = -3 + 34 * q; crownDrop = 14 * q;
      eyes = q > 0 ? 'x' : 'wide'; mouth = q > 0 ? 'wavy' : 'o'; prog = 1;
    }
    const rx = 42 * sx, ry = 40 * sy;

    if (pose === 'call') kingVines(ctx, time);
    if (pose === 'air') {
      // รากห้อยใต้ตัว
      ctx.strokeStyle = '#5fae3e'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      [-18, 0, 18].forEach(function (x, i) {
        ctx.beginPath(); ctx.moveTo(x, -6); ctx.quadraticCurveTo(x - 8, 6, x - 3 + i * 3, 14); ctx.stroke();
      });
    }
    ctx.rotate(lean);
    kingCape(ctx, cape, sy, lift, Math.sin(time * 2.6) * 2);
    if (k.dead && k.deadT > 1.0) {
      // เหลือเปลือกสองซีก
      const q = (k.deadT - 1.0) / 0.6;
      [-1, 1].forEach(function (side) {
        ctx.save();
        ctx.translate(side * (6 + q * 10), 0);
        ctx.rotate(side * (0.25 + q * 0.5));
        ctx.beginPath(); ctx.rect(side < 0 ? -60 : 0, -60, 60, 64); ctx.clip();
        kingBody(ctx, P, rx, 22);
        ctx.restore();
      });
    } else {
      // ก้านเขียว
      ctx.fillStyle = '#3f7a2a';
      ctx.fillRect(-6, -ry * 2 - 7, 11, 11);
      kingBody(ctx, P, rx, ry);
      const faceY = -ry * 1.22, mouthY = -ry * 0.66;
      if (pose === 'warn') { ctx.fillStyle = 'rgba(255,90,90,0.55)'; ellipse(ctx, -rx * 0.6, mouthY, 9, 6); ctx.fill(); ellipse(ctx, rx * 0.75, mouthY, 9, 6); ctx.fill(); }
      kingEyes(ctx, eyes, 6, faceY, ink, time);
      kingMouth(ctx, mouth, 7, mouthY, ink, prog);
      if (angry) {
        // คิ้วขมวดและเส้นเลือดโกรธ
        ctx.strokeStyle = ink; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-20, faceY - 17); ctx.lineTo(0, faceY - 7); ctx.moveTo(32, faceY - 17); ctx.lineTo(12, faceY - 7); ctx.stroke();
        ctx.strokeStyle = '#ffe0a0'; ctx.lineWidth = 2.5;
        ctx.beginPath();
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (d) {
          ctx.moveTo(-27 + d[0] * 8, -ry * 1.5 + d[1] * 2); ctx.lineTo(-27 + d[0] * 2, -ry * 1.5 + d[1] * 2); ctx.lineTo(-27 + d[0] * 2, -ry * 1.5 + d[1] * 8);
        });
        ctx.stroke();
      }
    }
    ctx.save();
    ctx.translate(crownX, -ry * 2 + 7 + crownDrop);
    ctx.rotate(tilt);
    kingCrown(ctx, white);
    ctx.restore();
    if (pose === 'warn') kingSparks(ctx, time, 14, -ry * 0.6);
    else if (pose === 'spit') {
      ctx.fillStyle = 'rgba(125,255,176,0.6)';
      poly(ctx, [30, -ry * 0.7, 62, -ry * 1.05, 54, -ry * 0.68, 66, -ry * 0.6, 54, -ry * 0.5, 60, -ry * 0.15, 30, -ry * 0.45]); ctx.fill();
    } else if (pose === 'crouch') {
      // ฝุ่นดันออกข้างตอนย่อ
      ctx.fillStyle = 'rgba(210,190,230,0.75)';
      [-1, 1].forEach(function (s) { ellipse(ctx, s * 56, -4, 7, 4); ctx.fill(); ellipse(ctx, s * 64, -9, 4, 3); ctx.fill(); });
    }
  }

  Renderer.prototype.drawKing = function (k, time) {
    const ctx = this.ctx;
    if (k.x + k.w + 80 < this.cx || k.x - 80 > this.cx + this.viewW) return;
    if (k.dead && k.deadT > 1.6) return;
    const still = this.kingStill(k, time), pose = kingPose(k, still);
    const art = this.hauntedImage('king');
    const white = k.flash - still > 0 || (k.dead && k.deadT < 0.3 && Math.floor(k.deadT * 14) % 2 === 0);
    const angry = !!k.angered && !k.dead && pose !== 'sleep';
    let cx = k.x + k.w / 2, by = k.y + k.h;
    if (art) { cx = Math.round(cx * this.S) / this.S; by = Math.round(by * this.S) / this.S; } // ตรงกริดพิกเซลจอ ภาพคมและไม่สั่น
    const fadeAt = art ? 1.2 : 1.0; // เริ่มจางหาย (ชีตมีภาพเปลือกให้เห็นก่อน)

    ctx.save();
    if (k.dead && k.deadT > fadeAt) ctx.globalAlpha = Math.max(0, 1 - (k.deadT - fadeAt) / (1.6 - fadeAt));
    ctx.translate(cx, by);
    // เงาบนพื้น (อยู่ที่พื้นแม้ตัวลอย)
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ellipse(ctx, 0, k.floorY - k.y, pose === 'air' ? 30 : 48, pose === 'air' ? 4 : 6); ctx.fill();
    ctx.scale(k.face < 0 ? -1 : 1, 1);
    if (angry) {
      // ไอโกรธสีแดง
      ctx.fillStyle = 'rgba(255,40,20,0.3)';
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (1 + i / 6), f = 1 + 0.12 * Math.sin(time * 11 + i * 2);
        const x = Math.cos(a), y = Math.sin(a);
        poly(ctx, [x * 40 - y * 9, -40 + y * 38 + x * 9, x * 64 * f, -40 + y * 60 * f, x * 40 + y * 9, -40 + y * 38 - x * 9]); ctx.fill();
      }
    }
    if (art) {
      if (pose === 'call') kingArms(ctx, art, time);
      kingSprite(ctx, white ? this.kingSheet(art, 'white') : angry ? this.kingSheet(art, 'angry') : art, kingCell(pose, k, time));
      if (pose === 'warn') kingSparks(ctx, time, 18, -36);
    } else kingByCode(ctx, k, pose, time, white, angry);
    ctx.restore();
    if (pose === 'stun') {
      // ดาววนเหนือหัว
      for (let i = 0; i < 3; i++) {
        const a = time * 4 + i * Math.PI * 2 / 3, x = cx + Math.cos(a) * 34, y = by - 100 + Math.sin(a) * 9;
        poly(ctx, [x, y - 7, x + 2, y - 2, x + 7, y, x + 2, y + 2, x, y + 7, x - 2, y + 2, x - 7, y, x - 2, y - 2]);
        paint(ctx, '#ffe95a', '#4a2a02', 1.2);
      }
    } else if (pose === 'sleep') {
      ctx.fillStyle = '#e6dcff';
      ctx.textAlign = 'center';
      for (let i = 0; i < 3; i++) {
        const t = (time * 0.6 + i / 3) % 1;
        ctx.font = '800 ' + Math.round(12 + t * 8) + 'px Kanit, system-ui, sans-serif';
        ctx.globalAlpha = Math.sin(t * Math.PI);
        ctx.fillText('Z', cx + (k.face < 0 ? -1 : 1) * (30 + t * 22), by - 72 - t * 36);
      }
      ctx.globalAlpha = 1;
    }
  };

  /** ตราบนโล่: ม่วง = ตรากลมลายพระจันทร์ / ส้ม = ตราเหลี่ยมลายสี่เหลี่ยม (ลายเดียวกับบล็อกสวิตช์) */
  function shieldBadge(c, color) {
    const P = BLOCK[color];
    if (color === 'purple') { ellipse(c, 16, 16, 15, 15); paint(c, P.dark, P.light, 2); moonMark(c, P); }
    else { c.beginPath(); c.rect(1, 1, 30, 30); paint(c, P.mid, P.light, 2); squareMark(c, P, P.line); }
  }

  /**
   * โล่ผีรอบบอส (ไม่วาดตอนหลับหรือแพ้) กลางโปร่งเห็นหน้าบอส ลายม่วง = พระจันทร์ ส้ม = สี่เหลี่ยม
   * ชีตมีภาพโดนยิงและเศษโล่หลังแตก ภาพสำรอง: ม่วง = วงกลม ส้ม = แปดเหลี่ยม
   */
  Renderer.prototype.drawKingShield = function (k, time) {
    if (k.dead || k.state === 'sleep') return;
    const ctx = this.ctx, R = KING_SHIELD_R, art = this.hauntedImage('kingShield');
    const still = this.kingStill(k, time);
    const color = k.shield || (art && k.breakT - still > 0 ? k.breakColor : null);
    const x = k.x + k.w / 2, y = k.y + k.h - KING_SHIELD_Y;
    if (!color || x + R + 16 < this.cx || x - R - 16 > this.cx + this.viewW) return;
    if (art) {
      const cell = !k.shield ? 3 : k.blockT - still > 0 ? 2 : Math.floor(time * 3) % 2;
      ctx.save();
      ctx.translate(Math.round(x * this.S) / this.S, Math.round((k.y + k.h) * this.S) / this.S); // จุดยึดเดียวกับตัวบอส
      kingSprite(ctx, art, cell + (color === 'orange' ? 4 : 0)); // ไม่กลับด้าน ลายพระจันทร์จึงหันทางเดิมเสมอ
      ctx.restore();
      return;
    }
    const P = BLOCK[color];
    const ring = function (r) {
      ctx.beginPath();
      if (color === 'purple') ctx.arc(x, y, r, 0, Math.PI * 2);
      else {
        for (let i = 0; i < 8; i++) {
          const a = (i + 0.5) * Math.PI / 4;
          ctx.lineTo(x + Math.cos(a) * r * 1.05, y + Math.sin(a) * r * 1.05);
        }
        ctx.closePath();
      }
    };
    ctx.save();
    ring(R);
    ctx.fillStyle = color === 'purple' ? 'rgba(160,100,255,0.16)' : 'rgba(255,150,50,0.16)';
    ctx.fill();
    ctx.strokeStyle = P.line; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = P.light; ctx.lineWidth = 3; ctx.stroke();
    ring(R - 7 + Math.sin(time * 5));
    ctx.globalAlpha = 0.6; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.globalAlpha = 1;
    const badge = this.sprite('kshield_' + color, 32, 32, function (c) { shieldBadge(c, color); });
    for (let i = 0; i < 8; i++) {
      const a = time * 0.4 + i * Math.PI / 4;
      ctx.drawImage(badge, x + Math.cos(a) * R - 10, y + Math.sin(a) * R - 10, 20, 20);
    }
    ctx.restore();
  };

  /** คลื่นทุบพื้น: ม้วนไฟผีสูง ~22 เอียงไปทางที่วิ่ง พร้อมเศษหิน */
  Renderer.prototype.drawWave = function (w, time) {
    const ctx = this.ctx;
    if (w.x + 40 < this.cx || w.x - 40 > this.cx + this.viewW) return;
    const f = Math.sin(w.t * 30) * 2;
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.scale(w.dir, 1);
    ctx.fillStyle = 'rgba(125,255,176,0.3)';
    ellipse(ctx, 0, -6, 20, 15); ctx.fill();
    poly(ctx, [-22, 0, -13, -11 + f, -9, -6, -2, -20 - f, 2, -11, 13, -23 + f, 12, -11, 16, 0]);
    paint(ctx, '#2ecc71', '#0e3d22', 2);
    poly(ctx, [-11, 0, -4, -11 - f, 0, -6, 9, -16 + f, 8, -7, 12, 0]);
    paint(ctx, '#b8ffd6');
    ctx.fillStyle = '#e8fff2';
    ctx.fillRect(-2, -4, 12, 4);
    ctx.fillStyle = '#b9aed0';
    ctx.fillRect(-19, -16 - f, 4, 4); ctx.fillRect(-25, -7 + f, 3, 3);
    ctx.restore();
  };

  // ── ความมืดสลัว (ข้อกำหนด §6.5) ───────────────────────────────
  // offscreen canvas ขนาด view ที่ความละเอียดครึ่งหน่วยโลก (แสงนุ่มอยู่แล้ว) สร้างใหม่เฉพาะตอนขนาดเปลี่ยน
  // แสงที่อยู่กับที่ (เทียน/โคม/สวิตช์) อบไว้ใน "แผนที่แสงคงที่" ทั้งด่านครั้งเดียวต่อด่าน
  // ทุกเฟรม: คัดลอกช่วงของแผนที่ที่อยู่ในจอ แล้วเจาะแสงที่ขยับได้ด้วย destination-out จากสไปรต์ gradient ที่แคชตามรัศมี
  const DARK_RGB = '20,8,36';
  const DARK_RES = 0.5; // พิกเซล offscreen ต่อ 1 หน่วยโลก
  // ขอบเผื่อรอบแผนที่แสงคงที่: clampCam ให้กล้องขึ้นเหนือด่านได้ 3 ช่อง + จอสั่นได้ถึง ~10 หน่วย
  // (ส่วนที่ยังเลยขอบเผื่อไปอีก drawDarkness เติมสีมืดให้เอง)
  const DARK_PAD = 4 * T;
  const DARK_LIGHT = { fire: 3.8 * T, minion: 2 * T, ball: 1.5 * T, sw: 1.2 * T, coin: 1.1 * T, decor: 1.4 * T, king: 3.8 * T, wave: 1.5 * T };
  // ความแรงของแสงที่ขยับได้: เหรียญเรืองพอให้เห็นในความมืดจัด / ฟักทองยิงไฟ (ตอนเตือนสว่างเต็ม) และฟักทองที่บอสเรียกเป็นแหล่งแสง
  const DARK_COIN_A = 0.7, DARK_FIRE_A = 0.9;
  // บล็อกสวิตช์เจาะความมืดเป็นสี่เหลี่ยมพอดีช่อง ขอบ/เส้นประจึงยังคมแม้อยู่นอกวงแสง (บล็อกโปร่งจางกว่าจึงเจาะมากกว่า)
  // ความมืดจัด (alpha 0.95) ต้องเจาะเกินครึ่งให้ลายขอบเหลือ >= 0.6 เท่าของตอนไม่มืด
  const DARK_CUT_SOLID = 0.62, DARK_CUT_GHOST = 0.68;
  // หนามเจาะเป็นรูปซี่หนามจาง ๆ ในแผนที่คงที่ (หนามไม่ขยับ) อ่านออกนอกวงแสงแต่ช่องว่างระหว่างซี่ยังมืด
  const DARK_CUT_SPIKE = 0.62;
  // รูปแบบความจางของแสง: soft = ค่อย ๆ จาง / pool = วงแสงผู้เล่น สว่างเต็มถึง ~0.55 ของรัศมีแล้วจางเร็ว
  const LIGHT_STOPS = {
    soft: [[0, 1], [0.45, 0.85], [0.75, 0.4], [1, 0]],
    pool: [[0, 1], [0.55, 1], [0.8, 0.35], [1, 0]]
  };

  /** สไปรต์แสงวงกลมรัศมี r พิกเซล offscreen: สร้างครั้งเดียวต่อ (รูปแบบ, รัศมี) */
  Renderer.prototype.lightSprite = function (r, kind) {
    const cache = this.lightCache || (this.lightCache = {});
    kind = kind || 'soft';
    const px = Math.max(2, Math.round(r));
    const key = kind + px;
    let s = cache[key];
    if (!s) {
      s = document.createElement('canvas');
      s.width = s.height = px * 2;
      const c = s.getContext('2d');
      const gr = c.createRadialGradient(px, px, 0, px, px, px);
      LIGHT_STOPS[kind].forEach(function (st) { gr.addColorStop(st[0], 'rgba(0,0,0,' + st[1] + ')'); });
      c.fillStyle = gr;
      c.fillRect(0, 0, px * 2, px * 2);
      cache[key] = s;
    }
    return s;
  };

  /** แผนที่แสงคงที่ทั้งด่าน: เติมสีมืด + เจาะแสงเทียน/เชิงเทียน/โคมฟักทอง/สวิตช์ (สร้างใหม่เมื่อเปลี่ยนด่านหรือ alpha) */
  Renderer.prototype.darkStaticMap = function (g) {
    const lv = g.lv, alpha = g.stage.dark.alpha;
    const hasSpikeArt = !!this.itemAtlas?.complete && this.itemAtlas.naturalWidth > 0;
    const m = this.darkMap;
    if (m && m.lv === lv && m.decor === this.decor && m.alpha === alpha && m.hasSpikeArt === hasSpikeArt) return m.cv;
    const cv = document.createElement('canvas');
    cv.width = Math.ceil((lv.w * T + 2 * DARK_PAD) * DARK_RES);
    cv.height = Math.ceil((lv.h * T + 2 * DARK_PAD) * DARK_RES);
    const c = cv.getContext('2d');
    c.fillStyle = 'rgba(' + DARK_RGB + ',' + alpha + ')';
    c.fillRect(0, 0, cv.width, cv.height);
    c.globalCompositeOperation = 'destination-out';
    const self = this;
    function light(wx, wy, r, a) {
      const rp = r * DARK_RES;
      c.globalAlpha = a;
      c.drawImage(self.lightSprite(rp), (wx + DARK_PAD) * DARK_RES - rp, (wy + DARK_PAD) * DARK_RES - rp, rp * 2, rp * 2);
    }
    for (let i = 0; i < this.decor.length; i++) {
      const d = this.decor[i];
      if (d.k === 'candle') light(d.x, d.y - 9 * d.s, DARK_LIGHT.decor, 0.75);
      else if (d.k === 'candelabra') light(d.x, d.y - 56, DARK_LIGHT.decor, 0.85);
      else if (d.k === 'jacklamp') light(d.x, d.y - 5, DARK_LIGHT.decor, 0.7);
    }
    for (let i = 0; i < lv.switches.length; i++) {
      const s = lv.switches[i];
      light((s.tx + 0.5) * T, (s.ty + 0.5) * T, DARK_LIGHT.sw, 0.8);
    }
    // Use the visible spike silhouette so the dark gaps stay aligned with the art.
    c.globalAlpha = DARK_CUT_SPIKE;
    for (let i = 0; i < lv.tiles.length; i++) {
      if (lv.tiles[i] !== TILE.SPIKE) continue;
      const tx = i % lv.w, ty = Math.floor(i / lv.w);
      const spike = this.tileSprite(lv, tx, ty, TILE.SPIKE);
      c.drawImage(spike, (tx * T + DARK_PAD) * DARK_RES, (ty * T + DARK_PAD) * DARK_RES, T * DARK_RES, T * DARK_RES);
    }
    this.darkMap = { lv: lv, decor: this.decor, alpha: alpha, hasSpikeArt: hasSpikeArt, cv: cv };
    return cv;
  };

  /** วาดความมืดทับฉาก เรียกจาก render() หลังอนุภาค ก่อน flash/minimap/HUD เมื่อ g.stage.dark */
  Renderer.prototype.drawDarkness = function (g, time) {
    const dk = g.stage.dark;
    const vw = Math.ceil(this.viewW), vh = Math.ceil(this.viewH);
    // +1 พิกเซล: ต้นทาง offscreen ปัดลงให้ตรงกริดพิกเซล offscreen (ขอบช่องตรงพิกเซลพอดี ไม่สั่นตามกล้อง)
    const bw = Math.ceil(vw * DARK_RES) + 1, bh = Math.ceil(vh * DARK_RES) + 1;
    let cv = this.darkCv;
    if (!cv || cv.width !== bw || cv.height !== bh) {
      cv = this.darkCv = document.createElement('canvas');
      cv.width = bw; cv.height = bh;
      this.darkCtx = cv.getContext('2d');
    }
    const map = this.darkStaticMap(g);
    const k = DARK_RES, c = this.darkCtx, ox = Math.floor(this.cx * k) / k, oy = Math.floor(this.cy * k) / k;
    const self = this;
    // 1) ช่วงของแผนที่คงที่ที่อยู่ในจอ (copy = แทนที่ทั้ง canvas ไม่ต้อง clear)
    //    ตัดกรอบต้นทางให้อยู่ในแผนที่ ส่วนที่เลยออกไป (copy ทิ้งไว้โปร่ง) เติมสีมืดเป็นแถบ ๆ
    const sx = Math.round((ox + DARK_PAD) * k), sy = Math.round((oy + DARK_PAD) * k);
    const x0 = Math.max(0, sx), y0 = Math.max(0, sy);
    const x1 = Math.min(map.width, sx + bw), y1 = Math.min(map.height, sy + bh);
    c.globalAlpha = 1;
    if (x1 > x0 && y1 > y0) {
      c.globalCompositeOperation = 'copy';
      c.drawImage(map, x0, y0, x1 - x0, y1 - y0, x0 - sx, y0 - sy, x1 - x0, y1 - y0);
      c.globalCompositeOperation = 'source-over';
    } else c.clearRect(0, 0, bw, bh);
    if (x0 > sx || y0 > sy || x1 < sx + bw || y1 < sy + bh) {
      const top = Math.max(0, Math.min(bh, y0 - sy)), bot = Math.max(top, Math.min(bh, y1 - sy));
      const lft = Math.max(0, Math.min(bw, x0 - sx)), rgt = Math.max(lft, Math.min(bw, x1 - sx));
      c.fillStyle = 'rgba(' + DARK_RGB + ',' + dk.alpha + ')';
      if (top > 0) c.fillRect(0, 0, bw, top);
      if (bot < bh) c.fillRect(0, bot, bw, bh - bot);
      if (lft > 0) c.fillRect(0, top, lft, bot - top);
      if (rgt < bw) c.fillRect(rgt, top, bw - rgt, bot - top);
    }
    c.globalCompositeOperation = 'destination-out';

    // เจาะแสงหนึ่งดวงที่ (wx, wy) โลก รัศมี r ความแรง a (0..1) ข้ามดวงที่อยู่นอกจอ
    function light(wx, wy, r, a, kind) {
      const x = (wx - ox) * k, y = (wy - oy) * k, rp = r * k;
      if (x + rp < 0 || y + rp < 0 || x - rp > bw || y - rp > bh) return;
      c.globalAlpha = a;
      c.drawImage(self.lightSprite(rp, kind), x - rp, y - rp, rp * 2, rp * 2);
    }

    // 2) บล็อกสวิตช์ในจอ: สี่เหลี่ยมพอดีช่อง แยกทึบ/โปร่ง (path ละชุด fill ละครั้ง)
    const lv = g.lv;
    const tx0 = Math.max(0, Math.floor(ox / T)), tx1 = Math.min(lv.w - 1, Math.floor((ox + vw) / T));
    const ty0 = Math.max(0, Math.floor(oy / T)), ty1 = Math.min(lv.h - 1, Math.floor((oy + vh) / T));
    const isGhost = CQ.Switches.isGhost;
    for (let pass = 0; pass < 2; pass++) {
      const ghostPass = pass === 1;
      let any = false;
      c.beginPath();
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const t = lv.tiles[ty * lv.w + tx];
          if ((t === TILE.PURPLE || t === TILE.ORANGE) && isGhost(lv, tx, ty) === ghostPass) {
            c.rect((tx * T - ox) * k, (ty * T - oy) * k, T * k, T * k);
            any = true;
          }
        }
      }
      if (any) {
        c.globalAlpha = ghostPass ? DARK_CUT_GHOST : DARK_CUT_SOLID;
        c.fill();
      }
    }

    // 3) แสงที่เปลี่ยนได้: เหรียญที่ยังไม่เก็บ (เรืองจาง ๆ) ฟักทองยิงไฟ (สว่างขึ้นตอน windT) ฟักทองที่บอสเรียก ลูกไฟ ผู้เล่น
    for (let i = 0; i < g.coins.length; i++) {
      const co = g.coins[i];
      if (!co.taken && !co.hidden) light(co.x, co.y, DARK_LIGHT.coin, DARK_COIN_A);
    }
    for (let i = 0; i < g.enemies.length; i++) {
      const e = g.enemies[i];
      if ((e.kind !== 'pfire' && !e.summoned) || (e.dead && e.deadT > 0.6)) continue;
      const wind = e.windT > 0 && !e.dead;
      light(e.x + e.w / 2, e.y + e.h / 2, e.summoned ? DARK_LIGHT.minion : DARK_LIGHT.fire * (wind ? 1.2 : 1), wind ? 1 : DARK_FIRE_A, 'pool');
    }
    if (g.fires) {
      for (let i = 0; i < g.fires.length; i++) light(g.fires[i].x, g.fires[i].y, DARK_LIGHT.ball, 0.9);
    }
    // สเตจบอสราชาฟักทอง: บอสมองเห็นได้ตลอดที่อยู่ในจอ (แม้หลับ) และคลื่นสว่างในตัว
    if (g.stage.bossKind === 'king') {
      const b = g.boss;
      if (b && !(b.dead && b.deadT > 1.6)) light(b.x + b.w / 2, b.y + b.h / 2, DARK_LIGHT.king, 1, 'pool');
      if (g.waves) {
        for (let i = 0; i < g.waves.length; i++) light(g.waves[i].x, g.waves[i].y - CQ.PumpkinKing.KING.WAVE_H / 2, DARK_LIGHT.wave, 1, 'pool');
      }
    }
    const p = g.deathAnim || g.player;
    light(p.x + p.w / 2, p.y + p.h / 2, dk.radius, 1, 'pool');

    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    // ขยายขึ้นจอแบบ nearest: ไล่สีของแสงต่างกันน้อยมากต่อพิกเซลจึงไม่เห็นเป็นขั้น แต่ถูกกว่า bilinear เต็มจอมาก (มือถือ DPR 3)
    const ctx = this.ctx;
    ctx.setTransform(this.S, 0, 0, this.S, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cv, ox - this.cx, oy - this.cy, bw / k, bh / k);
    ctx.imageSmoothingEnabled = true;
  };

  // ── ลูกไฟผี (เขียวผี ต่างจากลูกไฟบอส) — ctx ถูก translate ไปที่ลูกไฟแล้ว ──
  Renderer.prototype.drawGhostFire = function (s, time) {
    const ctx = this.ctx, r = s.r;
    const art = this.hauntedImage('fireball');
    if (art) {
      ctx.save();
      ctx.rotate(Math.atan2(s.vy, s.vx));
      sheetCell(ctx, art, Math.floor(time * 12) % 4, 32, -r * 2, -r * 1.4, r * 3.2, r * 2.8);
      ctx.restore();
      return;
    }
    const fl = 1 + Math.sin(time * 34 + s.y) * 0.1;
    ctx.save();
    ctx.rotate(Math.atan2(s.vy, s.vx));
    ctx.fillStyle = 'rgba(125,255,176,0.28)';
    ellipse(ctx, -r * 0.5, 0, r * 2.2 * fl, r * 1.7 * fl); ctx.fill();
    // หางเป็นคลื่นแบบผี
    const wv = Math.sin(time * 20 + s.x * 0.1) * r * 0.25;
    ctx.fillStyle = '#2ecc71';
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(-r * 1.4, -r * 1.05 + wv, -r * 2.8 * fl, -r * 0.2 + wv);
    ctx.quadraticCurveTo(-r * 1.9, 0, -r * 2.5 * fl, r * 0.5 - wv);
    ctx.quadraticCurveTo(-r * 1.3, r * 1.05 - wv, 0, r);
    ctx.arc(0, 0, r, Math.PI / 2, -Math.PI / 2, true);
    ctx.fill();
    ctx.fillStyle = '#7dffb0';
    ellipse(ctx, 0, 0, r * 0.78, r * 0.78); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#c9ffe4';
    ellipse(ctx, 0, 0, r * 0.42, r * 0.42); ctx.fill();
    // ตาเล็ก ๆ ให้ดูเป็นผีน่ารัก (ตั้งตรงเสมอ)
    ctx.fillStyle = '#145a32';
    const d = s.vx < 0 ? -1 : 1;
    ctx.fillRect(d * r * 0.5 - 1.6, -r * 0.55, 1.3, 1.6);
    ctx.fillRect(d * r * 0.5 + 0.8, -r * 0.55, 1.3, 1.6);
  };
})(window);
