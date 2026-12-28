/*
 * Coin Quest — HUD แบบเกมคลาสสิก (pixel art) วาดลง canvas ของเกม ไม่ใช้ฟอนต์หรือไฟล์ภาพภายนอก
 *
 * ทุกอย่างวัดเป็น "พิกเซล HUD" แล้วขยายด้วย P (จำนวน device px ต่อ 1 พิกเซล HUD เป็นจำนวนเต็ม ภาพจึงคม)
 * กรอบเหรียญและเวลาอยู่มุมซ้ายบน แถบความสามารถของตัวละครและแถบไอเทมอยู่ใต้กรอบ
 * ส่วนปุ่มมุมขวาบนเป็นปุ่ม DOM ที่แต่งให้เข้าชุด (css/style.css)
 */
(function (root) {
  'use strict';
  const CQ = root.CQ = root.CQ || {};

  const K = '#140b20';      // เส้นขอบนอก
  const FILL = '#241a42';   // พื้นกรอบ
  const FILL2 = '#2f2457';
  const RIM = '#f1ecff';    // ขอบในด้านสว่าง
  const RIM2 = '#9b90c4';   // ขอบในด้านเงา

  // ตัวเลขพิกเซล 5x7
  const FONT = {
    '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
    '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
    '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
    '3': ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'],
    '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
    '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
    '6': ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
    '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
    '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
    '9': ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
    ':': ['..', '##', '##', '..', '##', '##', '..'],
    '.': ['..', '..', '..', '..', '..', '##', '##'],
    '/': ['....#', '...#.', '...#.', '..#..', '.#...', '.#...', '#....']
  };

  // ไอคอน 9x9
  const ICONS = {
    coin: { m: { k: K, y: '#ffd23f', L: '#fff3a0', Y: '#d48a00' }, r: ['..kkkkk..', '.kyyyyyk.', 'kyLLLyyYk', 'kyLyyyyYk', 'kyLyyyyYk', 'kyyyyyyYk', 'kyyyyyYYk', '.kYYYYYk.', '..kkkkk..'] },
    // เหรียญลับ (สเตจ 1)
    secret: { m: { k: K, y: '#a874ff', L: '#efe0ff', Y: '#6b3fc4' }, r: ['..kkkkk..', '.kyyyyyk.', 'kyyyLyyYk', 'kyyLLLyYk', 'kyLLLLLYk', 'kyyLLLyYk', 'kyyyLyYYk', '.kYYYYYk.', '..kkkkk..'] },
    clock: { m: { k: K, w: '#ffffff', W: '#c9c2e6' }, r: ['..kkkkk..', '.kwwwwwk.', 'kwwwkwwwk', 'kwwwkwwwk', 'kwwwkkwwk', 'kwwwwwwwk', 'kwwwwwwWk', '.kWWWWWk.', '..kkkkk..'] },
    star: { m: { k: K, y: '#ffd23f', L: '#fff3a0', Y: '#e09b00' }, r: ['....k....', '...kyk...', 'kkkkLykkk', 'kyLyyyyYk', '.kyyyyYk.', '..kyyyk..', '.kyyYyyk.', '.kyk.kYk.', '.kk...kk.'] },
    mush: { m: { k: K, r: '#ff4d6a', w: '#ffffff', s: '#f7e7c6', S: '#d9bf92' }, r: ['..kkkkk..', '.krrwrrk.', 'krwwrrwrk', 'krrrrrrrk', '.kkkkkkk.', '..kssSk..', '..kssSk..', '..kkkkk..', '.........'] },
    wing: { m: { k: K, w: '#ffffff', W: '#a9d4f5', y: '#ffd23f' }, r: ['.........', 'kk.....kk', 'kwk...kwk', 'kwWk.kWwk', 'kwwWkWwwk', '.kwwywwk.', '..kWWWk..', '...kkk...', '.........'] },
    // ความสามารถของตัวละคร: ลอยตัว (Mew) และโล่กันตาย (Aclaire)
    float: { m: { k: K, w: '#ffffff', W: '#b9d0ff', b: '#7fb0ff' }, r: ['.........', '...kkk...', '.kkwwwkk.', 'kwwwwwwwk', 'kwwwwwwWk', 'kWwwwwWWk', '.kkkkkkk.', '..b...b..', '.b..b..b.'] },
    guard: { m: { k: K, p: '#ff8fc0', P: '#d9467f', L: '#ffd3e6' }, r: ['kkkkkkkkk', 'kLLppppPk', 'kLppppPPk', 'kLppppPPk', 'kpppppPPk', '.kppppPk.', '.kpppPPk.', '..kpPPk..', '...kkk...'] },
    // Boss Stage: พลังชีวิต (หัวใจ) และบอส (หัวกะโหลก)
    heart: { m: { k: K, r: '#ff4d6a', L: '#ffc2cd', R: '#c42a48' }, r: ['.kkk.kkk.', 'kLLrkrrrk', 'kLrrrrrRk', 'krrrrrrRk', '.krrrrRk.', '..krrRk..', '...kRk...', '....k....', '.........'] },
    skull: { m: { k: K, w: '#f0e6d8', W: '#b9ab98', r: '#ff3b3b' }, r: ['..kkkkk..', '.kwwwwwk.', 'kwwwwwwWk', 'kwrrwrrWk', 'kwrrwrrWk', 'kwwwkwwWk', '.kwwwwWk.', '..kwkWk..', '...kkk...'] },
    // สเตจ 4: สีโล่ของราชาฟักทอง แยกด้วยลายเหมือนบล็อก (ม่วง = พระจันทร์เสี้ยว, ส้ม = สี่เหลี่ยมหน้าฟักทอง)
    moon: { m: { k: K, p: '#a274e6', L: '#efe2ff' }, r: ['...kkk...', '..kLpk.k.', '.kLpk.kLk', 'kLLpk..k.', 'kLLpk....', 'kLLppk.kk', '.kLpppkpk', '..kppppk.', '...kkkk..'] },
    square: { m: { k: K, o: '#ff9b2a', L: '#ffe2b0' }, r: ['kkkkkkkkk', 'kLLLLLLLk', 'kLoooooLk', 'kLokokoLk', 'kLoooooLk', 'kLokkkoLk', 'kLoooooLk', 'kLLLLLLLk', 'kkkkkkkkk'] }
  };
  const POWER_COLOR = { wing: ['#bfe6ff', '#6fb8ef'], mush: ['#ff9db0', '#ff4d6a'], star: ['#fff3a0', '#ffc21a'], float: ['#e2edff', '#7fb0ff'], guard: ['#ffd3e6', '#ff6fa8'] };
  const DIM = '#5a5078';
  const POWERS = ['wing', 'mush', 'star'];

  function textW(str) {
    let w = 0;
    for (let i = 0; i < str.length; i++) w += FONT[str[i]][0].length + 1;
    return w - 1;
  }

  const COIN_W = 4 + 9 + 3 + textW('00/00') + 5;
  const TIME_W = 4 + 9 + 3 + textW('00:00.0') + 5;
  const ROW_H = 17;     // ความสูงกรอบปกติ
  const TIMED_H = 23;   // กรอบเวลาโหมดจับเวลา (มีแถบเวลา)
  const POWER_W = 66, POWER_H = 15, GAP = 2;
  const BOSS_W = 120;

  /** ขนาดพิกเซล HUD (device px) ตามขนาดจอ อย่างน้อย 2 css px */
  function pixelSize(cssW, cssH, dpr) {
    return Math.max(Math.round(Math.min(cssW, cssH) * dpr / 240), Math.round(2 * dpr), 2);
  }

  /**
   * จัดตำแหน่ง HUD และมินิแมพ (หน่วย device px)
   * o = { P, ox, oy: มุมซ้ายบนของ HUD, right: ขอบซ้ายของกลุ่มปุ่ม, vw: ความกว้างจอ, timed, ratio: สัดส่วนสูง/กว้างของมินิแมพ, dpr }
   */
  function layout(o) {
    const P = o.P;
    const rowH = o.timed ? TIMED_H : ROW_H;
    const gap = 6 * P;
    const L = { P: P, ox: o.ox, oy: o.oy, timed: o.timed, rowH: rowH, timeX: COIN_W + GAP, timeY: 0 };
    let rowRight = o.ox + (COIN_W + GAP + TIME_W) * P;
    if (rowRight + gap > o.right) {
      // จอแคบ: กรอบเวลาลงไปอยู่ใต้กรอบเหรียญ ไม่ให้ชนปุ่ม
      L.timeX = 0;
      L.timeY = ROW_H + GAP;
      rowRight = o.ox + Math.max(COIN_W, TIME_W) * P;
    }
    const bottom = L.timeY + rowH; // ขอบล่างของกรอบ (พิกเซล HUD)
    const space = o.right - gap - (rowRight + gap);
    if (space >= 160 * o.dpr) {
      // มินิแมพอยู่แถวเดียวกับกรอบ ระหว่างกรอบเวลากับปุ่ม
      const w = Math.min(340 * o.dpr, space);
      L.minimap = { x: rowRight + gap + (space - w) / 2, y: o.oy + (ROW_H * P) / 2 - (w * o.ratio) / 2, w: w, h: w * o.ratio };
      L.powersY = bottom + GAP;
    } else {
      // จอแคบ: มินิแมพอยู่ใต้กรอบ แถบไอเทมอยู่ใต้มินิแมพ
      const w = Math.min(300 * o.dpr, o.vw - o.ox * 2);
      L.minimap = { x: o.ox, y: o.oy + (bottom + 4) * P, w: w, h: w * o.ratio };
      L.powersY = Math.ceil((L.minimap.y + L.minimap.h - o.oy) / P) + 4;
    }
    return L;
  }

  function Painter(ctx, L) { this.ctx = ctx; this.L = L; }
  Painter.prototype.px = function (x, y, w, h, c) {
    const L = this.L;
    this.ctx.fillStyle = c;
    this.ctx.fillRect(L.ox + x * L.P, L.oy + y * L.P, w * L.P, h * L.P);
  };
  /** กรอบหน้าต่างมุมตัด: ขอบดำ + ขอบในสว่าง/เงา + พื้นเข้ม */
  Painter.prototype.panel = function (x, y, w, h) {
    this.px(x + 1, y, w - 2, h, K);
    this.px(x, y + 1, w, h - 2, K);
    this.px(x + 1, y + 1, w - 2, h - 2, RIM);
    this.px(x + 2, y + h - 2, w - 3, 1, RIM2);
    this.px(x + w - 2, y + 2, 1, h - 3, RIM2);
    this.px(x + 2, y + 2, w - 4, h - 4, K);
    this.px(x + 3, y + 3, w - 6, h - 6, FILL);
    this.px(x + 3, y + 3, w - 6, 1, FILL2);
  };
  /** dim = วาดเป็นสีจาง (เช่น โล่ที่ใช้ไปแล้ว) */
  Painter.prototype.icon = function (name, x, y, dim) {
    const ic = ICONS[name];
    for (let r = 0; r < ic.r.length; r++) {
      const row = ic.r[r];
      for (let c = 0; c < row.length; c++) {
        if (row[c] === '.') continue;
        this.px(x + c, y + r, 1, 1, dim && row[c] !== 'k' ? DIM : ic.m[row[c]]);
      }
    }
  };
  /** ตัวเลขพิกเซลพร้อมเงาเข้มด้านล่างขวา คืนตำแหน่ง x ถัดไป */
  Painter.prototype.text = function (str, x, y, color) {
    for (let pass = 0; pass < 2; pass++) {
      let cx = x;
      for (let i = 0; i < str.length; i++) {
        const g = FONT[str[i]];
        for (let r = 0; r < g.length; r++) {
          for (let c = 0; c < g[r].length; c++) {
            if (g[r][c] !== '#') continue;
            if (pass === 0) this.px(cx + c + 1, y + r + 1, 1, 1, K);
            else this.px(cx + c, y + r, 1, 1, color);
          }
        }
        cx += g[0].length + 1;
      }
      if (pass === 1) return cx;
    }
    return x;
  };
  /** แถบแบบแถบเลือดเกมเก่า */
  Painter.prototype.bar = function (x, y, w, h, frac, cols) {
    this.px(x, y, w, h, K);
    this.px(x + 1, y + 1, w - 2, h - 2, '#3a2f60');
    const fw = Math.max(0, Math.round((w - 2) * Math.max(0, Math.min(1, frac))));
    if (fw <= 0) return;
    this.px(x + 1, y + 1, fw, h - 2, cols[1]);
    this.px(x + 1, y + 1, fw, 1, cols[0]);
    for (let i = x + 6; i < x + 1 + fw; i += 6) this.px(i, y + 2, 1, h - 3, 'rgba(0,0,0,0.18)');
  };

  function fmt(t) {
    const m = Math.floor(t / 60), s = Math.floor(t % 60), d = Math.floor((t * 10) % 10);
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s + '.' + d;
  }

  function timeColors(frac) {
    if (frac < 0.1) return ['#ffb0a0', '#ff4b3a'];
    if (frac < 0.35) return ['#ffe3a0', '#ff9b2a'];
    return ['#fff7b0', '#ffd23f'];
  }

  /** วาด HUD จากสถานะเกม g  (ctx ต้องไม่มี transform) */
  function draw(ctx, g, L, time) {
    const pt = new Painter(ctx, L);
    // เหรียญ
    pt.panel(0, 0, COIN_W, ROW_H);
    pt.icon('coin', 4, 4);
    const bump = g.bumpT != null && time - g.bumpT < 0.22;
    const x = pt.text((g.collected < 10 ? '0' : '') + g.collected, 16, bump ? 4 : 5, bump ? '#ffffff' : '#ffd23f');
    pt.text('/' + g.goal, x, 5, '#cfc8ea');
    // เวลา
    const timed = !!g.limit;
    const left = timed ? Math.max(0, g.limit - g.time) : 0;
    const warn = timed && left < 10;
    const ty = L.timeY;
    pt.panel(L.timeX, ty, TIME_W, L.rowH);
    pt.icon('clock', L.timeX + 4, ty + 4);
    pt.text(fmt(timed ? left : g.time), L.timeX + 16, ty + 5, warn && Math.floor(time * 4) % 2 === 0 ? '#ff6a5a' : '#ffffff');
    if (timed) {
      const frac = left / g.limit;
      pt.bar(L.timeX + 4, ty + 15, TIME_W - 8, 5, frac, timeColors(frac));
    }
    const p = g.player;
    let y = L.powersY;
    // เหรียญลับ: เก็บแล้ว/ทั้งหมด แสดงตั้งแต่เริ่มให้รู้ว่าสเตจนี้มีของซ่อนอยู่
    const sc = g.secrets;
    if (sc) {
      const sb = sc.bumpT != null && time - sc.bumpT < 0.22;
      const str = '/' + sc.total;
      pt.panel(0, y, 16 + textW(String(sc.total)) + 1 + textW(str) + 5, POWER_H);
      pt.icon('secret', 4, y + 3);
      const sx = pt.text(String(sc.collected), 16, y + (sb ? 3 : 4), sb ? '#ffffff' : '#d9bfff');
      pt.text(str, sx, y + 4, '#cfc8ea');
      y += POWER_H + 1;
    }
    // Boss Stage: พลังชีวิต (หัวใจเต็ม/ว่าง) กะพริบเมื่อเหลือ 1 ขีด
    if (p.hpMax > 0) {
      const low = p.hp === 1 && Math.floor(time * 4) % 2 === 0;
      pt.panel(0, y, 5 + p.hpMax * 10, POWER_H);
      for (let i = 0; i < p.hpMax; i++) pt.icon('heart', 3 + i * 10, y + 3, i >= p.hp || low);
      y += POWER_H + 1;
    }
    // Boss Stage: แถบพลังชีวิตบอส (แสดงเมื่อบอสตื่น)
    const b = g.boss;
    if (b && b.state !== 'sleep' && !(b.dead && b.deadT > 1.2)) {
      const angry = b.hp <= b.hpMax / 2;
      pt.panel(0, y, BOSS_W, POWER_H);
      // ราชาฟักทอง: ไอคอนบอกสีโล่ด้วยลาย โล่แตกแล้วเป็นกะโหลก
      const shield = g.stage && g.stage.bossKind === 'king' && !b.dead ? b.shield : null;
      pt.icon(shield === 'purple' ? 'moon' : shield === 'orange' ? 'square' : 'skull', 3, y + 3);
      pt.bar(14, y + 5, BOSS_W - 18, 5, b.hp / b.hpMax, b.flash > 0 ? ['#ffffff', '#ffe0d8'] : angry ? ['#ffb0a0', '#ff3b2a'] : ['#ffcf9a', '#e8661e']);
      y += POWER_H + 1;
    }
    if (g.deathAnim) return;
    // ความสามารถของตัวละคร
    if (p.floatMax > 0 && p.floatT < p.floatMax) {
      // Mew: เวลาลอยตัวที่เหลือ (แสดงเมื่อเริ่มใช้ แตะพื้นแล้วเต็มและซ่อน)
      pt.panel(0, y, POWER_W, POWER_H);
      pt.icon('float', 3, y + 3, p.floatT <= 0);
      pt.bar(14, y + 5, POWER_W - 18, 5, p.floatT / p.floatMax, POWER_COLOR.float);
      y += POWER_H + 1;
    }
    if (p.guardMax > 0) {
      // Aclaire: โล่พร้อม = แถบเต็ม, ใช้แล้ว = แถบเติมตามเวลาฟื้น
      const broken = p.guard <= 0;
      pt.panel(0, y, POWER_W, POWER_H);
      pt.icon('guard', 3, y + 3, broken);
      pt.bar(14, y + 5, POWER_W - 18, 5, broken ? 1 - p.guardCooldown / CQ.PHYS.GUARD_REGEN : 1, POWER_COLOR.guard);
      y += POWER_H + 1;
    }
    // ไอเทมที่ใช้งานอยู่ (กะพริบช่วง 2 วินาทีสุดท้าย)
    const pw = p.pw;
    for (let i = 0; i < POWERS.length; i++) {
      const k = POWERS[i], t = pw[k];
      if (!(t > 0)) continue;
      if (t < 2 && Math.floor(time * 8) % 2 === 0) { y += POWER_H + 1; continue; }
      pt.panel(0, y, POWER_W, POWER_H);
      pt.icon(k, 3, y + 3);
      pt.bar(14, y + 5, POWER_W - 18, 5, t / CQ.PHYS.POWER_TIME, POWER_COLOR[k]);
      y += POWER_H + 1;
    }
  }

  CQ.HUD = { pixelSize: pixelSize, layout: layout, draw: draw, ICONS: ICONS };
})(typeof window !== 'undefined' ? window : globalThis);
