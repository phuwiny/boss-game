/* QA บอสราชาฟักทอง (สเตจ 4) ในเบราว์เซอร์จริง (Playwright Chromium)
 *   node tools/2026-12-24_qa-king.cjs [phase]      phase: visual (ค่าเริ่มต้น) | art | fight | music
 *   visual: วาง state บอส/โล่/คลื่นเอง แล้วตรวจภาพที่ 1366×768, 390×844, 844×390
 *           หลังวาง state แล้วไม่เดินเกมอีก ภาพจึงไม่โดน main.js แก้
 *           ตรวจชุดเดียวกันสองรอบ: ชีตภาพจริง และภาพสำรอง (ปิดกั้นไฟล์บอสกับโล่)
 *           และปล่อยให้บอสทุบพื้นจริงที่ 740×360 กับ 844×390 ดูว่าแผนที่ย่อบังหัวบอสตอนลอยสูงสุดหรือไม่
 *   art:    ไฟล์ชีตบอส/โล่ และช่องที่วาดจริงในแต่ละสถานะ (เทียบพิกเซลที่ drawKing/drawKingShield วาดกับทุกช่องในชีต)
 *           ฐานตัว การกลับด้าน และการใช้ภาพสำรองแยกไฟล์ รวมทั้งไฟล์ที่มาหรือพังกลางไฟต์
 *   fight:  เล่นห้องบอสผ่าน main.js จริงด้วยคีย์บอร์ด/คลิกจริง (วาง state เฉพาะตอนจัดฉาก)
 *           รวมการเดินจากเช็กพอยต์ที่ 360×640, 390×844, 844×390, 1366×768 ว่าเห็นบอสตอนบอสตื่น
 *           มือถือแนวตั้งเดินอีกรอบแบบหน้าเว็บจำสเตจ 4 ไว้จากครั้งก่อน และตรวจว่าการซูมเท่ากันทุกทางที่เข้าสเตจ
 *   music:  เพลงของสเตจ 4 ผ่าน main.js จริง ใช้ AudioContext จำลองที่เดินเวลาเอง จึงรู้ได้จากโน้ตที่ถูกสั่งจริง
 *           ว่าเล่นเพลงไหน ตำแหน่งไหน จังหวะเท่าไร (ไม่ได้ฟังเสียง)
 *   QA_PORT (ค่าเริ่มต้น 8021) / QA_OUT=<โฟลเดอร์ screenshot> / QA_DPR (ค่าเริ่มต้น 1)
 * นาฬิกาของหน้าเว็บอยู่ในมือสคริปต์ และ fight ใช้ Math.random ที่มี seed ผลจึงซ้ำได้ทุกรอบไม่ขึ้นกับความเร็วเครื่อง
 * มี assertion ไหน FAIL จะจบด้วย exit code 1 (phase ที่ไม่รู้จักจบด้วย 2)
 * Tooling only: no runtime dependency for the game.
 */
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const phase = process.argv[2] || 'visual';
const PORT = Number(process.env.QA_PORT || 8021);
const DPR = Number(process.env.QA_DPR || 1);
const SHOTS = process.env.QA_OUT || path.join(os.tmpdir(), 'cq-king-visual');
const SIZES = [
  { w: 1366, h: 768, touch: false },
  { w: 390, h: 844, touch: true },
  { w: 844, h: 390, touch: true }
];
// จอที่ให้เกมเดินจริง: มือถือใช้ DPR 2 เหมือนเครื่องจริง (เกมใช้ไม่เกิน 2)
const WAKE_SIZES = [
  { w: 360, h: 640, touch: true, dpr: 2 }, { w: 390, h: 844, touch: true, dpr: 2 },
  { w: 844, h: 390, touch: true, dpr: 2 }, { w: 1366, h: 768 }
];
const HOP_SIZES = [{ w: 740, h: 360, touch: true, dpr: 2 }, { w: 844, h: 390, touch: true, dpr: 2, ring: true }]; // ring = ขอบโล่ต้องพ้นแผนที่ด้วย
// ชีตบอสและโล่: key = ชื่อใน HAUNTED_ART ของ js/render-haunted.js
const SHEETS = {
  king: { file: 'assets/haunted/2026-12-24_pumpkin-king.png', w: 1024, h: 1024 },
  kingShield: { file: 'assets/haunted/2026-12-24_pumpkin-king-shield.png', w: 1024, h: 512 }
};

let failed = 0, passed = 0;
function check(name, ok, info) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'ok    ' : 'FAIL  ') + name + (ok || info === undefined ? '' : '  → ' + JSON.stringify(info)));
}

const halves = []; // เรียกแต่ละตัว = ส่งส่วนที่เหลือของไฟล์ที่ขอด้วย ?half
/** เซิร์ฟเวอร์ของเกม คำขอที่ลงท้าย ?half ได้แค่ 40% แรกของไฟล์แล้วค้างไว้ */
function serve() {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404).end(); return; }
      res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
      if (!req.url.endsWith('?half')) { res.end(data); return; }
      const n = Math.floor(data.length * 0.4);
      res.setHeader('Content-Length', data.length);
      res.write(data.subarray(0, n));
      halves.push(() => res.end(data.subarray(n)));
    });
  });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}

/** requestAnimationFrame/performance.now อยู่ในมือสคริปต์ เกมเดินเฉพาะตอนเรียก __step */
function freezeClock() {
  let now = 1000, q = [];
  Object.defineProperty(performance, 'now', { value: () => now, configurable: true });
  window.requestAnimationFrame = cb => { q.push(cb); return q.length; };
  window.cancelAnimationFrame = () => {};
  window.__step = n => {
    for (let i = 0; i < n; i++) { now += 1000 / 60; const cbs = q; q = []; cbs.forEach(cb => cb(now)); }
  };
}

/**
 * ในหน้าเว็บ: วาง state ตาม spec แล้ววาด 1 เฟรม (ไม่เดินเกม)
 * spec = { boss: ฟิลด์ที่ทับ makeKing หรือ null, lift: ลอยเหนือพื้น (px), hit: โดนกระสุน 1 นัด, waves: [{dx, dir}] dx จากกึ่งกลางบอส,
 *          pumpkins: [{dx, summoned, ...}] ฟักทองกระโดดบนพื้น, sw: สีบล็อกที่ทึบ, focus: เลื่อนกึ่งกลางกล้องจากกึ่งกลางบอส (px) }
 */
function pose(spec) {
  const CQ = window.CQ, g = CQ.debug.game, r = CQ.debug.renderer, T = CQ.PHYS.T;
  const k = CQ.PumpkinKing.makeKing(g.lv);
  const home = { x: k.x + k.w / 2, floor: k.y + k.h };
  if (spec.boss) {
    Object.assign(k, { state: 'fight' }, spec.boss);
    k.y = k.floorY - (spec.lift || 0);
    if (spec.hit) CQ.PumpkinKing.hitKing(k, g.lv, 1, []);
    g.boss = k;
  } else g.boss = null;
  g.waves = (spec.waves || []).map(w => ({ x: home.x + w.dx, y: home.floor, dir: w.dir, dist: 40, t: 0.2 }));
  g.enemies = g.enemies.filter(e => !e.posed).concat((spec.pumpkins || []).map(o => {
    const e = CQ.Pumpkin.makePumpkin({ kind: 'phop', tx: 0, ty: 0 });
    return Object.assign(e, { posed: true, x: home.x + o.dx - e.w / 2, y: home.floor - e.h }, o);
  }));
  g.particles.length = 0; g.shake = 0; g.flash = 0;
  const p = g.player;
  p.x = home.x - 9 * T; p.y = home.floor - p.h; p.vx = 0; p.vy = 0; p.face = 1; p.invuln = 0;
  if (spec.sw) CQ.Switches.setState(g.lv, spec.sw, [p]);
  const cam = r.clampCam(home.x + (spec.focus || 0) - r.viewW / 2, home.floor - r.viewH * 0.62);
  r.cam.x = cam.x; r.cam.y = cam.y;
  r.render(g, 10);
  return { home: home, cx: r.cx, cy: r.cy, S: r.S, W: document.getElementById('game').width, H: document.getElementById('game').height };
}

/** พิกเซล RGB ของกรอบ (พิกัดโลก) จาก canvas เกม คืน null ถ้ากรอบล้นจอ */
function grab(rect) {
  const r = window.CQ.debug.renderer, c = document.getElementById('game');
  const x = Math.round((rect.x - r.cx) * r.S), y = Math.round((rect.y - r.cy) * r.S);
  const w = Math.round(rect.w * r.S), h = Math.round(rect.h * r.S);
  if (x < 0 || y < 0 || x + w > c.width || y + h > c.height) return null;
  const d = c.getContext('2d').getImageData(x, y, w, h).data, rgb = [];
  for (let i = 0; i < d.length; i += 4) rgb.push(d[i], d[i + 1], d[i + 2]);
  return rgb;
}

const lum = (a, i) => 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2];
function meanLum(a) { let s = 0; for (let i = 0; i < a.length; i += 3) s += lum(a, i); return s / (a.length / 3); }
/** สัดส่วนพิกเซลที่ต่างกันชัด (ช่องสีใดต่างเกิน 24) */
function diffFrac(a, b) {
  let n = 0;
  for (let i = 0; i < a.length; i += 3) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 24) n++;
  return n / (a.length / 3);
}
function maskDiff(a, b) {
  let x = 0, u = 0;
  for (let i = 0; i < a.length; i++) { if (a[i] || b[i]) u++; if (a[i] !== b[i]) x++; }
  return u ? x / u : 0;
}

/**
 * ในหน้าเว็บ: เดิน stepKing จริงจนปล่อยท่าถัดไป แล้วคืนท่าที่ renderer จะวาด
 * count = ลำดับท่าในรอบโกรธ (0 = ไฟผี, 2 = เรียกฟักทอง)
 */
function playAct([count, minions, until]) {
  const CQ = window.CQ, PK = CQ.PumpkinKing, lv = CQ.debug.game.lv;
  const k = PK.makeKing(lv);
  const ctx = { lv: lv, p: { x: k.x - 200, y: k.y, w: 20, h: 28, dead: false }, fires: [], waves: [], minions: minions };
  PK.hitKing(k, lv, 1, []); // ปลุก
  Object.assign(k, { angered: true, hp: 20, count: count, rest: 0 });
  for (let i = 0; i < 240; i++) {
    const ev = [];
    PK.stepKing(k, ctx, 1 / 120, ev);
    if (ev.some(e => e.type === until)) return { pose: CQ.debug.renderer.kingPose(k), fires: ctx.fires.length };
  }
  return { pose: null, why: 'no ' + until };
}

/** ท่าที่ต้องดูต่างกัน (โล่ปิดไว้ทุกท่า เทียบเฉพาะตัวบอส) ท่าเดียวกันที่มีหลายภาพต้องต่างกันด้วย */
const OPEN = { shield: null, openT: 3 };
const POSES = {
  sleep: { boss: { state: 'sleep' } },
  idle: { boss: OPEN },
  inhale: { boss: Object.assign({ act: 'windFire', actT: 0.6, hp: 20, angered: true }, OPEN) }, // สีเดียวกับ call: ต้องแยกออกตั้งแต่ต้นท่า
  warn: { boss: Object.assign({ act: 'windFire', actT: 0.2 }, OPEN) },
  call: { boss: Object.assign({ act: 'windCall', actT: 0.2, hp: 20, angered: true }, OPEN) },
  spit: { boss: Object.assign({ act: 'idle', spitT: 0.2 }, OPEN) },
  crouch: { boss: Object.assign({ act: 'windSlam', actT: 0.2 }, OPEN) },
  air: { boss: Object.assign({ act: 'air', vy: 0 }, OPEN), lift: 44 },
  slam: { boss: Object.assign({ landT: 0.2 }, OPEN) },
  stun: { boss: Object.assign({ stunT: 1 }, OPEN) },
  hit: { boss: OPEN, hit: true },
  angry: { boss: Object.assign({ hp: 20, angered: true }, OPEN) },
  shock: { boss: Object.assign({ dead: true, deadT: 0.29, hp: 0 }, OPEN) },
  dead: { boss: Object.assign({ dead: true, deadT: 0.6, hp: 0 }, OPEN) },
  shell: { boss: Object.assign({ dead: true, deadT: 1.1, hp: 0 }, OPEN) }
};

/** จดข้อผิดพลาดของหน้า ไม่นับการโหลดไฟล์ที่เทสต์ปิดกั้นเอง (blocked = key ใน SHEETS) */
function watchErrors(page, blocked, warnings) {
  const errors = [], own = (blocked || []).map(k => SHEETS[k].file);
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => {
    const url = m.location().url || '';
    if (m.type() !== 'error' && !(warnings && m.type() === 'warning')) return;
    if (!own.some(f => url.endsWith(f))) errors.push('console: ' + m.text() + ' ' + url);
  });
  return errors;
}

/** ให้ไฟล์ชีตที่ระบุโหลดไม่ได้ */
async function blockSheets(context, keys) {
  for (const k of keys || []) await context.route('**/' + SHEETS[k].file, r => r.abort());
}

/** รอไฟล์ภาพ: วนเช็กด้วย timer เพราะปกติ waitForFunction วนด้วย requestAnimationFrame ซึ่ง freezeClock หยุดไว้ (ภาพมาช้ากว่าเช็กครั้งแรกจะค้าง) */
const loaded = (page, cond, arg) => page.waitForFunction(cond, arg, { polling: 50 });

/** เปิดหน้าเกมจนสคริปต์ทำงานครบ (เครื่องที่งานล้นมือ networkidle มาก่อนสคริปต์จบได้) */
async function openPage(page, query) {
  await page.goto('http://127.0.0.1:' + PORT + '/' + query, { waitUntil: 'networkidle' });
  await page.waitForLoadState('load');
}

async function openGame(browser, size, blocked) {
  const context = await browser.newContext({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: DPR, hasTouch: size.touch, isMobile: size.touch });
  await context.addInitScript(freezeClock);
  await blockSheets(context, blocked);
  const page = await context.newPage();
  const errors = watchErrors(page, blocked);
  await openPage(page, '?seed=qa-king');
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.stage-haunted').click();
  await page.evaluate(() => window.__step(2));
  await page.locator('#btn-normal').click();
  await page.waitForFunction(() => CQ.debug.state === 'playing');
  await page.evaluate(() => window.__step(30));
  await loaded(page, () => Object.values(CQ.debug.renderer.hauntedImages || {}).every(i => !i || i.complete) && CQ.debug.renderer.itemAtlas.complete);
  await page.evaluate(() => window.__step(2));
  await page.addStyleTag({ content: '#toast { display: none !important; }' });
  return { context, page, errors };
}

/**
 * รูปทรงของโล่โดยไม่พึ่งสี จากโล่ที่วาดเดี่ยว ๆ (ต้องมี g.boss ที่มีโล่):
 * outline = พิกเซลทึบ (เส้นวง + ตรา), mark = ลายในตราด้านขวาสุดของวง (ต่างจากสีพื้นของตราเอง)
 * badge = [ระยะกึ่งกลางตราจากศูนย์กลางโล่, ขนาดตรา] หน่วยโลก ตราของภาพสำรองกับชีตอยู่คนละรัศมี
 */
function shieldPattern([color, badge]) {
  const r = window.CQ.debug.renderer, k = window.CQ.debug.game.boss, main = r.ctx;
  k.shield = color;
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.ceil(150 * r.S);
  r.ctx = cv.getContext('2d');
  const cx = r.cx, cy = r.cy;
  r.cx = k.x + k.w / 2 - 75; r.cy = k.y + k.h - 56 - 75;
  r.ctx.setTransform(r.S, 0, 0, r.S, -r.cx * r.S, -r.cy * r.S);
  r.drawKingShield(k, 0); // เวลา 0: ตราของภาพสำรองที่หมุนรอบวงอยู่ด้านขวาพอดี
  const d = r.ctx.getImageData(0, 0, cv.width, cv.height).data, outline = [];
  for (let i = 3; i < d.length; i += 4) outline.push(d[i] > 180);
  const side = Math.round(badge[1] * 0.6 * r.S); // เฉพาะกลางตรา ไม่เอาขอบ
  const px = r.ctx.getImageData(Math.round((75 + badge[0]) * r.S - side / 2), Math.round(75 * r.S - side / 2), side, side).data, count = {};
  r.ctx = main; r.cx = cx; r.cy = cy;
  let base = null;
  for (let i = 0; i < px.length; i += 4) {
    const key = px[i] + ',' + px[i + 1] + ',' + px[i + 2];
    count[key] = (count[key] || 0) + 1;
    if (!base || count[key] > count[base]) base = key;
  }
  const bg = base.split(',').map(Number), mark = [];
  for (let i = 0; i < px.length; i += 4) mark.push(Math.max(Math.abs(px[i] - bg[0]), Math.abs(px[i + 1] - bg[1]), Math.abs(px[i + 2] - bg[2])) > 40);
  return { outline: outline, mark: mark };
}

/** ไอคอนแถบบอสใน HUD ตรงกับบิตแมป CQ.HUD.ICONS[name] ทุกพิกเซลหรือไม่ */
function hudIconIs(name) {
  const CQ = window.CQ, r = CQ.debug.renderer, L = r.hud, ic = CQ.HUD.ICONS && CQ.HUD.ICONS[name];
  if (!ic) return { ok: false, why: 'no icon ' + name };
  const data = document.getElementById('game').getContext('2d');
  const y0 = L.powersY + 16 + 3; // ใต้แถบหัวใจ (สูง 15 + ช่องว่าง 1)
  let bad = 0, n = 0;
  for (let row = 0; row < ic.r.length; row++) {
    for (let col = 0; col < ic.r[row].length; col++) {
      const ch = ic.r[row][col];
      if (ch === '.') continue;
      const px = data.getImageData(Math.floor(L.ox + (3 + col + 0.5) * L.P), Math.floor(L.oy + (y0 + row + 0.5) * L.P), 1, 1).data;
      const hex = '#' + [0, 1, 2].map(i => px[i].toString(16).padStart(2, '0')).join('');
      n++;
      if (hex !== ic.m[ch]) bad++;
    }
  }
  return { ok: n > 0 && bad === 0, bad: bad, n: n };
}

async function visualAt(browser, size, mode) {
  const sheets = mode === 'sheets', tag = size.w + 'x' + size.h + ' ' + mode;
  const { context, page, errors } = await openGame(browser, size, sheets ? [] : Object.keys(SHEETS));
  try {
    const shot = name => page.screenshot({ path: path.join(SHOTS, tag.replace(' ', '_') + '_' + name + '.png') });
    const posed = spec => page.evaluate(pose, spec);

    const using = await page.evaluate(keys => keys.map(k => !!CQ.debug.renderer.hauntedImage(k)), Object.keys(SHEETS));
    check(tag + ' king and shield files are ' + (sheets ? 'loaded' : 'blocked'), using.every(u => u === sheets), using);

    // render ต้องทนได้เมื่อ g.waves ยังไม่มี (main.js ก่อน Task 4)
    check(tag + ' render without g.waves', await page.evaluate(() => {
      const g = CQ.debug.game;
      delete g.waves;
      CQ.debug.renderer.render(g, 1);
      return true;
    }).catch(() => false));
    check(tag + ' no castle throne in the king room', await page.evaluate(() => !CQ.debug.renderer.decor.some(d => d.k === 'throne')));
    check(tag + ' renderer has drawKing / drawKingShield / drawWave', await page.evaluate(() => ['drawKing', 'drawKingShield', 'drawWave'].every(n => typeof CQ.debug.renderer[n] === 'function')));

    // ── ท่าต่าง ๆ: วาดทุกท่าที่จุดเดียวกัน ตัดกรอบเดิมรอบตัวบอส (พิกัดโลกคงที่) แล้วเทียบกันทุกคู่ ──
    const crops = {};
    for (const [name, spec] of Object.entries(POSES)) {
      // เทียบที่ตำแหน่งเดียวกันบนฉากหลังเดียวกัน (ไม่ยก) ไม่งั้นฉากหลังที่ต่างกันทำให้ผ่านเอง
      const at = await posed(Object.assign({}, spec, { lift: 0 }));
      crops[name] = await page.evaluate(grab, { x: at.home.x - 70, y: at.home.floor - 120, w: 140, h: 126 });
      if (spec.lift) await posed(spec); // ภาพ screenshot แสดงตอนลอยจริง
      await shot('pose-' + name);
    }
    const names = Object.keys(crops);
    check(tag + ' every pose is fully on screen', names.every(n => crops[n]), names.filter(n => !crops[n]));
    const same = [];
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        const a = crops[names[i]], b = crops[names[j]];
        const f = a && b ? diffFrac(a, b) : 0;
        if (f < 0.03) same.push(names[i] + '=' + names[j] + ' ' + f.toFixed(3));
      }
    }
    check(tag + ' ' + names.length + ' poses differ pairwise (>= 3% of pixels)', same.length === 0, same);

    // ── ท่าพ่นจาก state ที่ stepKing สร้างจริง (ไม่ตั้งฟิลด์ท่าเอง) ──
    for (const [name, args, pose, fires] of [
      ['fire breath', [0, 0, 'fire'], 'spit', 3],
      ['real summon', [2, 0, 'summon'], 'idle', 0],
      ['summon replaced by fire', [2, 2, 'fire'], 'spit', 3]
    ]) {
      const got = await page.evaluate(playAct, args);
      check(tag + ' stepKing ' + name + ' draws ' + pose, got.pose === pose && got.fires === fires, got);
    }

    // ── โล่: รูปร่าง (ลาย) ต้องต่างกันโดยไม่พึ่งสี ──
    const sh = {};
    for (const color of [null, 'purple', 'orange']) {
      const at = await posed({ boss: color ? { shield: color } : OPEN, sw: color === 'purple' ? 'orange' : 'purple' });
      sh[color] = await page.evaluate(grab, { x: at.home.x - 70, y: at.home.floor - 124, w: 140, h: 128 });
      await shot('shield-' + (color || 'none'));
    }
    const cover = sh.purple && sh.orange && sh.null ? Math.min(diffFrac(sh.purple, sh.null), diffFrac(sh.orange, sh.null)) : 0;
    check(tag + ' both shields are visible', cover > 0.05, cover);
    await posed({ boss: { shield: 'purple' }, sw: 'orange' });
    const badge = sheets ? [52, 17] : [60, 20];
    const pp = await page.evaluate(shieldPattern, ['purple', badge]), po = await page.evaluate(shieldPattern, ['orange', badge]);
    check(tag + ' shield outlines differ in shape, not only colour', maskDiff(pp.outline, po.outline) >= 0.1, maskDiff(pp.outline, po.outline));
    check(tag + ' shield marks differ in pattern, not only colour', maskDiff(pp.mark, po.mark) >= 0.3, maskDiff(pp.mark, po.mark));
    let gray = 0;
    for (let i = 0; i < sh.purple.length; i += 3) if (Math.abs(lum(sh.purple, i) - lum(sh.orange, i)) > 12) gray++;
    check(tag + ' shields differ in grayscale (>= 5% of pixels)', gray / (sh.purple.length / 3) >= 0.05, gray / (sh.purple.length / 3));

    // ── ความสว่างเทียบกับฉากมืดข้าง ๆ (ห่างเกินรัศมีแสง) ──
    for (const [name, spec] of [['asleep', POSES.sleep], ['fighting', POSES.idle], ['angry', POSES.angry]]) {
      const at = await posed(Object.assign({ focus: -60 }, spec)); // เลื่อนกล้องให้จอแคบเห็นทั้งบอสและฉากมืด
      const box = await page.evaluate(() => CQ.PumpkinKing.kingBox(CQ.debug.game.boss));
      const king = await page.evaluate(grab, box);
      const dark = await page.evaluate(grab, { x: at.home.x - 180, y: box.y, w: 34, h: box.h });
      const ratio = king && dark ? meanLum(king) / meanLum(dark) : 0;
      check(tag + ' ' + name + ' king is >= 1.5x brighter than the dark beside it', ratio >= 1.5, ratio);
    }
    // คลื่นเดี่ยว ๆ ไม่มีบอส จึงไม่ได้แสงจากบอส
    const at = await posed({ boss: null, waves: [{ dx: -40, dir: -1 }, { dx: 40, dir: 1 }], focus: -40 });
    const dark = await page.evaluate(grab, { x: at.home.x - 150, y: at.home.floor - 22, w: 26, h: 22 });
    for (const dx of [-40, 40]) {
      const box = await page.evaluate(([x, y]) => CQ.PumpkinKing.waveBox({ x: x, y: y }), [at.home.x + dx, at.home.floor]);
      const wave = await page.evaluate(grab, box);
      const ratio = wave && dark ? meanLum(wave) / meanLum(dark) : 0;
      check(tag + ' wave at ' + dx + ' is >= 1.5x brighter than the dark beside it', ratio >= 1.5, ratio);
    }
    // วงแสง pool เอง: อ่าน alpha ของชั้นความมืดตรง ๆ (สีของบอส/คลื่นสว่างพอผ่านข้อบนได้แม้ไม่เจาะแสง)
    // จุดตรวจ: กึ่งกลาง และขอบวงสว่างเต็มด้านซ้าย/บน เทียบกับภาพเดียวกันที่ไม่มีบอส/คลื่น/ฟักทอง (outside = จุดนอกวง ต้องมืดเท่าเดิม)
    const P = -812; // คอลัมน์ 9 ของห้อง: แสงของผู้เล่น โคม และเทียนไปไม่ถึง
    for (const [name, spec, pts, outside] of [
      ['king (3.8T)', { boss: OPEN }, [[0, -42], [-60, -42], [0, -102]]],
      ['wave (1.5T)', { waves: [{ dx: -60, dir: -1 }] }, [[-60, -11], [-80, -11], [-60, -31]]],
      ['summoned pumpkin (2T)', { boss: null, focus: P, pumpkins: [{ dx: P, summoned: true }] }, [[P, -12], [P - 32, -12], [P + 32, -12], [P, -44]], [P - 68, -12]]
    ]) {
      const alpha = [];
      for (const sp of [spec, { boss: null }]) {
        const a = await posed(Object.assign({ focus: spec.focus || -60 }, sp));
        alpha.push(await page.evaluate(([x, floor, pts]) => {
          const r = CQ.debug.renderer, k = 0.5; // DARK_RES ของ js/render-haunted.js
          const c = r.darkCv.getContext('2d'), ox = Math.floor(r.cx * k) / k, oy = Math.floor(r.cy * k) / k;
          return pts.map(p => c.getImageData(Math.floor((x + p[0] - ox) * k), Math.floor((floor + p[1] - oy) * k), 1, 1).data[3]);
        }, [a.home.x, a.home.floor, outside ? pts.concat([outside]) : pts]));
      }
      if (outside) check(tag + ' darkness outside the light of the ' + name + ' stays', alpha[0].pop() === alpha[1].pop());
      const mean = v => v.reduce((s, n) => s + n, 0) / v.length;
      check(tag + ' darkness is cut around the ' + name, alpha[0].every(v => v <= 60) && mean(alpha[1]) - mean(alpha[0]) >= 50, { lit: alpha[0], unlit: alpha[1] });
    }
    // ความแรงของแสงที่กึ่งกลางต้องเท่ากับฟักทองยิงไฟตอนพัก (รัศมีต่างกันได้ ความแรงต้องเท่ากัน)
    const centre = async o => {
      const a = await posed({ boss: null, focus: P, pumpkins: [Object.assign({ dx: P }, o)] });
      return page.evaluate(([x, floor]) => {
        const r = CQ.debug.renderer, k = 0.5, ox = Math.floor(r.cx * k) / k, oy = Math.floor(r.cy * k) / k;
        return r.darkCv.getContext('2d').getImageData(Math.floor((x - ox) * k), Math.floor((floor - 12 - oy) * k), 1, 1).data[3];
      }, [a.home.x + P, a.home.floor]);
    };
    const minionA = await centre({ summoned: true }), restingA = await centre({ kind: 'pfire', windT: 0 });
    check(tag + ' a summoned pumpkin light is as strong as a resting fire pumpkin', minionA === restingA, { summoned: minionA, pfire: restingA });
    // ฟักทองกระโดดทั่วไป (ห้อง 1–6) และตัวที่บอสเรียกซึ่งแตกจนภาพหายแล้ว: ชั้นความมืดเหมือนไม่มีฟักทองทุกพิกเซล
    const layer = async pumpkins => {
      await posed({ boss: null, focus: P, pumpkins });
      return page.evaluate(() => { const c = CQ.debug.renderer.darkCv; return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.filter((v, i) => i % 4 === 3).join(); });
    };
    const night = await layer([]);
    check(tag + ' an ordinary jumping pumpkin leaves the darkness as it is', await layer([{ dx: P }]) === night);
    check(tag + ' a summoned pumpkin lights up until its last picture fades', await layer([{ dx: P, summoned: true, dead: true, deadT: 0.5 }]) !== night && await layer([{ dx: P, summoned: true, dead: true, deadT: 0.65 }]) === night);
    await posed({ boss: null, focus: P, pumpkins: [{ dx: P, summoned: true }, { dx: P - 90 }] });
    await shot('summoned-pumpkin');
    await posed({ boss: { act: 'idle', rest: 1.8, shield: null, openT: 3 }, waves: [{ dx: -100, dir: -1 }, { dx: 80, dir: 1 }], focus: -40 });
    await shot('slam-wave');

    // ── ไอคอนแถบพลังบอส ──
    for (const [name, spec] of [['moon', { boss: { shield: 'purple' }, sw: 'orange' }], ['square', { boss: { shield: 'orange' }, sw: 'purple' }], ['skull', { boss: OPEN, sw: 'purple' }]]) {
      await posed(spec);
      const res = await page.evaluate(hudIconIs, name);
      check(tag + ' HUD shows ' + name, res.ok, res);
      await shot('hud-' + name);
    }
    check(tag + ' no console/page errors', errors.length === 0, errors);
  } finally {
    await context.close();
  }
}

/** ในหน้าเว็บ: เดินเกมตั้งแต่บอสลอยจนลงพื้น คืนเฟรมที่ปลายเถาอยู่สูงสุดบนจอ เทียบกรอบแผนที่ย่อ (css px) */
function topOfHop() {
  const g = CQ.debug.game, r = CQ.debug.renderer, k = g.boss, A = window.__art, m = r.minimapRect;
  const pad = 4; // ขอบกรอบรอบแผนที่ใน drawMinimap
  const y = part => (k.y + k.h + part.top - r.cy) * r.scale;
  let best = null;
  for (let i = 0; k.act === 'air' && i < 120; i++) { // บอสที่ไม่ยอมลงพื้นต้อง FAIL ไม่ใช่ค้างทั้งรอบ
    const king = A.look('king', k, window.__clock);
    if (!best || y(king) < best.king) {
      best = {
        king: y(king), shield: y(A.look('kingShield', k, window.__clock)), cell: king.cell, score: king.score, lift: k.floorY - k.y, shake: g.shake,
        under: (k.x - r.cx) * r.scale < m.x + m.w + pad && (k.x + k.w - r.cx) * r.scale > m.x - pad
      };
    }
    window.__step(1);
  }
  return Object.assign({ panel: m.y + m.h + pad, landed: k.act !== 'air' }, best);
}

/** บอสทุบพื้นจริงบนจอเตี้ย ผู้เล่นยืนบนพื้นตรงที่บอสกระโดดผ่านใต้แผนที่ย่อ */
async function hopAt(browser, size) {
  const tag = size.w + 'x' + size.h + ' ';
  const { context, page, errors } = await openArt(browser, { size });
  try {
    await wakeCalm(page);
    await step(page, 120); // ผู้เล่นยืนนิ่ง กล้องตามมาถึง
    await setBoss(page, { count: 2, rest: 0 });
    need('บอสกระโดด', await until(page, g => g.boss.act === 'air', 60));
    const t = await page.evaluate(topOfHop);
    check(tag + 'the king really hops, drawn from the air cell, under the minimap', t.landed && t.cell === 8 && t.score >= 0.99 && t.lift > 28 && t.under && t.shake === 0 && (await read(page)).onGround, t);
    check(tag + 'the vine tip stays below the minimap panel at the top of the hop', t.king >= t.panel, t);
    if (size.ring) check(tag + 'the shield ring stays below it too', t.shield >= t.panel, t);
    console.log('      [hop] ' + tag + 'gap under the panel: vine tip ' + (t.king - t.panel).toFixed(1) + ' px, shield ' + (t.shield - t.panel).toFixed(1) + ' px');
    check(tag + 'no console/page errors', errors.length === 0, errors);
  } finally {
    await context.close();
  }
}

/** ข้อความของทุก toast( ใน js/main.js เป็นนิพจน์ต้นฉบับ พร้อมตาราง ITEM_INFO และ stageLabel ที่นิพจน์เหล่านั้นใช้ */
function toastSources() {
  const src = fs.readFileSync(path.join(root, 'js', 'main.js'), 'utf8');
  const exprs = [];
  const re = /(function\s+)?\btoast\(/g;
  for (let m; (m = re.exec(src));) {
    if (m[1]) continue;
    let i = re.lastIndex, depth = 1, quote = null;
    for (; depth; i++) {
      const c = src[i];
      if (quote) { if (c === '\\') i++; else if (c === quote) quote = null; }
      else if (c === "'" || c === '"' || c === '`') quote = c;
      else if (c === '(') depth++;
      else if (c === ')') depth--;
    }
    exprs.push(src.slice(re.lastIndex, i - 1));
  }
  const items = src.match(/const ITEM_INFO = \{[\s\S]*?\n  \};/)[0];
  const label = src.match(/function stageLabel\(stage\) \{[\s\S]*?\n  \}/)[0];
  const secretPlace = src.match(/const SECRET_PLACE = \{[^}]*\};/)[0]; // ข้อความเหรียญลับสเตจ 1
  return { exprs, items, label, secretPlace };
}

/** ในหน้าเว็บ: ประเมินทุกนิพจน์กับค่าที่ยาวที่สุดที่เกมใช้ได้ (ตัวแปรที่ไม่รู้จัก = โยน error ให้เทสต์ FAIL) */
function allMessages(s) {
  const out = new Set();
  const fns = s.exprs.map(e => new Function('g', 'p', 'P', 'n', 'left', 'info', 'stageLabel', 'ITEM_INFO', 'SECRET_PLACE', 'e', 'return (' + e + ');'));
  const stageLabel = new Function(s.label + '; return stageLabel;')();
  const items = new Function(s.items + ' return ITEM_INFO;')();
  const places = new Function(s.secretPlace + ' return SECRET_PLACE;')();
  for (const stage of CQ.STAGES) for (const char of CQ.CHARACTERS) for (const mode of ['normal', 'timed']) for (const info of Object.values(items)) {
    const g = { stage, char, mode, collected: 80, goal: 80 };
    for (const zone of Object.keys(places)) {
      const e = { coin: { zone }, zoneDone: 5, zoneTotal: 5 };
      for (const fn of fns) out.add(fn(g, { hp: 5, hpMax: 5 }, CQ.PHYS, 5, 40, info, stageLabel, items, places, e));
    }
  }
  return [...out];
}

/** ในหน้าเว็บ: ใส่ข้อความลง #toast จริง แล้ววัดว่าอยู่ในจอไหม กี่บรรทัด และบรรทัดสุดท้ายเหลือกี่คำ */
function measureToast(msg) {
  const el = document.getElementById('toast');
  el.style.transition = 'none';
  el.textContent = msg;
  el.classList.add('show');
  const box = el.getBoundingClientRect(), range = document.createRange(), lines = [];
  for (let i = 0; i < msg.length; i++) {
    range.setStart(el.firstChild, i); range.setEnd(el.firstChild, i + 1);
    const r = range.getClientRects()[0];
    if (!r || !r.width) continue;
    const mid = r.top + r.height / 2;
    if (!lines.some(l => Math.abs(l.mid - mid) < 10)) lines.push({ mid, from: i });
  }
  const last = msg.slice(lines[lines.length - 1].from);
  const words = [...new Intl.Segmenter('th', { granularity: 'word' }).segment(last)].filter(w => w.isWordLike).length;
  return {
    msg, lines: lines.length, last, words,
    inside: box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth && box.bottom <= window.innerHeight && el.scrollWidth <= el.clientWidth
  };
}

/** ข้อความสั้นกลางจอ: อยู่ในจอทุกข้อความ และข้อความตอนบอสตื่นบนมือถือแนวตั้งไม่ตกบรรทัดแบบเหลือคำเดียว */
async function toasts(browser) {
  const WAKE_SIZES = ['360x640', '390x844'];
  const src = toastSources();
  for (const [w, h] of [[320, 568], [360, 640], [390, 844], [844, 390]]) {
    const size = w + 'x' + h, tag = 'toast ' + size;
    const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    await context.addInitScript(freezeClock);
    const page = await context.newPage();
    const errors = watchErrors(page);
    await openPage(page, '?seed=qa-king');
    await page.evaluate(() => document.fonts.ready);
    // วัดในหน้าเกมจริง (หน้าแรกทับข้อความ)
    await page.locator('.stage-haunted').click();
    await page.evaluate(() => window.__step(2));
    await page.locator('#btn-normal').click();
    await page.evaluate(() => window.__step(30));
    const msgs = await page.evaluate(allMessages, src);
    check(tag + ' collected the messages from js/main.js', src.exprs.length >= 20 && msgs.includes(MSG.wake) && msgs.includes('เหรียญลับบนฟ้าครบ 5/5!'), { calls: src.exprs.length, messages: msgs.length });
    for (const fallback of [false, true]) {
      // รอบสอง = เบราว์เซอร์ที่ไม่รู้จัก text-wrap: balance
      if (fallback) await page.addStyleTag({ content: '#toast { text-wrap: wrap !important; }' });
      const how = fallback ? ' without balance' : '';
      const got = [];
      for (const msg of msgs) got.push(await page.evaluate(measureToast, msg));
      const out = got.filter(t => !t.inside);
      check(tag + how + ' every message stays inside the screen', out.length === 0, out.slice(0, 3));
      if (WAKE_SIZES.includes(size)) {
        const wake = got.find(t => t.msg === MSG.wake);
        check(tag + how + ' wake message takes at most two lines', wake.lines <= 2, wake);
        if (!fallback) check(tag + ' wake message never leaves the last word alone', wake.lines === 1 || wake.words >= 2, wake);
      }
      if (!fallback) {
        await page.evaluate(measureToast, MSG.wake);
        await page.screenshot({ path: path.join(SHOTS, 'toast-wake-' + size + '.png') });
      }
    }
    check(tag + ' no console/page errors', errors.length === 0, errors);
    await context.close();
  }
}

async function visual(browser) {
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const size of SIZES) await Promise.all(['sheets', 'fallback'].map(mode => visualAt(browser, size, mode)));
  await Promise.all(HOP_SIZES.map(size => hopAt(browser, size)));
  await toasts(browser);
  console.log('screenshots: ' + SHOTS);
}

// ── fight ───────────────────────────────────────────────────────
const MSG = {
  wake: 'ราชาฟักทองตื่นแล้ว! สลับสวิตช์เพื่อทำลายโล่',
  block: 'โล่กันกระสุนไว้! สลับสีบล็อกให้ตรงกับโล่',
  open: 'โล่แตกแล้ว! ยิงเลย',
  angry: 'ราชาฟักทองโกรธแล้ว!',
  down: 'ปราบราชาฟักทองได้แล้ว!'
};
const FAR = 1e9; // พักท่าโจมตีไว้ (ตั้ง boss.rest) ตอนตรวจเรื่องอื่น

/** Math.random แบบมี seed (บอสเดินสุ่ม) */
function seedRandom(seed) {
  let s = seed >>> 0 || 1;
  window.__seed = v => { s = v >>> 0 || 1; };
  Math.random = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/** store ของเบราว์เซอร์ที่ครั้งก่อนจบไว้ที่สเตจ id: หน้าแรกเปิดมาโดยเลือกสเตจนั้นอยู่แล้ว */
const remembered = id => ({ 'coinquest.stage': id });

/**
 * เปิดหน้าแรกแล้วเลือกสเตจ: o = { id: ตัวละคร, stage: id ของสเตจ (ค่าเริ่มต้น haunted = สเตจ 4), store: localStorage ที่ใส่ไว้ก่อน,
 *   custom: ใช้ ?seed= (ไม่บันทึกสถิติ), size: { w, h, touch, dpr } (ค่าเริ่มต้น 1366×768), blocked: ชีตที่โหลดไม่ได้,
 *   route(context): ตั้ง route เพิ่มเอง }
 */
async function openMenu(browser, o) {
  const size = o.size || { w: 1366, h: 768 };
  const context = await browser.newContext({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: size.dpr || DPR, hasTouch: !!size.touch, isMobile: !!size.touch });
  await context.addInitScript(freezeClock);
  await context.addInitScript(seedRandom, 20261224);
  if (o.init) await context.addInitScript(o.init);
  await context.addInitScript(kv => { for (const k in kv) localStorage.setItem(k, kv[k]); }, Object.assign({ 'coinquest.char': o.id || 'bobo' }, o.store));
  if (o.route) await o.route(context);
  else await blockSheets(context, o.blocked);
  const page = await context.newPage();
  const errors = watchErrors(page, o.blocked, true);
  await openPage(page, o.custom === false ? '' : '?seed=qa-king');
  const last = o.store && o.store['coinquest.stage'];
  if (last) need('หน้าแรกเปิดมาที่สเตจที่จำไว้ (' + last + ')', await page.evaluate(() => CQ.debug.stageId) === last);
  // จดเสียงและข้อความที่เกมเรียกจริง
  await page.evaluate(() => {
    window.__sfx = []; window.__toasts = [];
    const sfx = CQ.Audio.sfx;
    Object.keys(sfx).forEach(k => { const f = sfx[k]; sfx[k] = function () { window.__sfx.push(k); return f.apply(this, arguments); }; });
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => window.__toasts.push(n.textContent)))).observe(document.getElementById('toast'), { childList: true });
  });
  await page.locator('.stage-' + (o.stage || 'haunted')).click();
  await step(page, 2);
  return { context, page, errors };
}

async function openFight(browser, o) {
  const h = await openMenu(browser, o);
  await h.page.locator(o.mode === 'timed' ? '#btn-timed' : '#btn-normal').click();
  await step(h.page, 10);
  return h;
}

const step = (page, n) => page.evaluate(n => window.__step(n), n);

/** เดินเกมทีละเฟรมจน cond(g, arg) เป็นจริง หรือครบ max เฟรม (60 เฟรม = 1 วินาทีในเกม) */
const until = (page, cond, max, arg) => page.evaluate(([src, max, arg]) => {
  const f = (0, eval)('(' + src + ')');
  for (let i = 0; ; i++) {
    if (f(CQ.debug.game, arg)) return true;
    if (i >= max) return false;
    window.__step(1);
  }
}, [String(cond), max, arg]);

/** กดปุ่มจริงค้างไว้จนเงื่อนไขเป็นจริง แล้วปล่อย */
async function hold(page, keys, cond, max, arg) {
  for (const k of keys) await page.keyboard.down(k);
  const ok = await until(page, cond, max, arg);
  for (const k of keys) await page.keyboard.up(k);
  return ok;
}

/** เล่นทีละเฟรม: think(g, arg) ในหน้าเว็บบอกปุ่มที่ต้องกด (null = พอแล้ว) แล้วกดคีย์บอร์ดจริงตามนั้น */
async function steer(page, think, max, arg) {
  const down = new Set();
  let done = false;
  for (let i = 0; i <= max && !done; i++) {
    const want = await page.evaluate(([src, arg]) => (0, eval)('(' + src + ')')(CQ.debug.game, arg), [String(think), arg]);
    done = want === null;
    for (const k of [...down]) if (done || !want.includes(k)) { await page.keyboard.up(k); down.delete(k); }
    if (done) break;
    for (const k of want) if (!down.has(k)) { await page.keyboard.down(k); down.add(k); }
    await step(page, 1);
  }
  for (const k of down) await page.keyboard.up(k);
  return done;
}

/** ขั้นตอนที่ต้องสำเร็จก่อนไปต่อ: ไม่สำเร็จ = หยุดฉากนั้น (นับเป็น FAIL) */
function need(what, ok) { if (!ok) throw new Error('ไปต่อไม่ได้: ' + what); }

/** พิกัดในห้องบอส (px): col = ช่องนับจากขอบซ้ายห้อง */
const roomX = (page, col) => page.evaluate(col => { const r = CQ.debug.game.lv.rooms; return (r[r.length - 1].tx0 + col) * CQ.PHYS.T; }, col);

/** จัดฉาก: วางผู้เล่นยืนโดยกึ่งกลางอยู่ที่ x และเท้าอยู่ที่ขอบบนของแถว row (14 = พื้นห้อง) */
const place = (page, x, row) => page.evaluate(([x, row]) => {
  const p = CQ.debug.game.player;
  p.x = x - p.w / 2; p.y = (row === undefined ? 14 : row) * CQ.PHYS.T - p.h; p.vx = 0; p.vy = 0; p.ride = null; p.onGround = true;
}, [x, row === undefined ? 14 : row]);

const setBoss = (page, patch) => page.evaluate(patch => { Object.assign(CQ.debug.game.boss, patch); }, patch);

const read = page => page.evaluate(() => {
  const g = CQ.debug.game, b = g.boss, p = g.player;
  return {
    state: CQ.debug.state, time: g.time, deaths: g.deaths, sw: g.lv.sw, pending: g.lv.swPending.size, defeated: g.bossDefeated,
    hp: p.hp, guard: p.guard, invuln: p.invuln, x: p.x + p.w / 2, feet: p.y + p.h, onGround: p.onGround,
    boss: { state: b.state, hp: b.hp, x: b.x, w: b.w, t: b.t, shield: b.shield, openT: b.openT, stunT: b.stunT, act: b.act, angered: b.angered, dead: b.dead, dropped: b.dropped },
    fires: g.fires.length, waves: (g.waves || { length: -1 }).length, summoned: g.enemies.filter(e => e.summoned).length,
    coins: g.coins.filter(c => c.boss && !c.hidden && !c.taken).length
  };
});

const heard = (page, name) => page.evaluate(n => window.__sfx.filter(s => s === n).length, name);
const said = (page, msg) => page.evaluate(m => window.__toasts.filter(t => t === m).length, msg);

/** เดินด้วยคีย์บอร์ดจนกึ่งกลางตัวถึง x แล้วหยุดนิ่ง */
async function walkTo(page, x) {
  const dir = await page.evaluate(x => { const p = CQ.debug.game.player; return Math.sign(x - p.x - p.w / 2) || 1; }, x);
  need('เดินถึง ' + x, await hold(page, [dir > 0 ? 'ArrowRight' : 'ArrowLeft'], (g, [x, dir]) => (x - g.player.x - g.player.w / 2) * dir <= 9, 1200, [x, dir]));
  need('หยุดนิ่ง', await until(page, g => g.player.vx === 0 && g.player.onGround, 90));
}

/** กระโดดจากพื้นขึ้นแท่นสี (ช่องซ้ายสุด col) แล้วไปยืนใต้สวิตช์กลางแท่น */
async function mount(page, col) {
  const x = await roomX(page, col);
  await walkTo(page, x - 48);
  need('ขึ้นแท่นคอลัมน์ ' + col, await hold(page, ['ArrowRight', 'Space'], (g) => g.player.onGround && g.player.y + g.player.h === 11 * CQ.PHYS.T, 90));
  await walkTo(page, x + 48);
}

const awake = g => g.boss.state !== 'sleep';

/** วางผู้เล่นในระยะที่บอสตื่น แล้วถอยมายืนที่คอลัมน์ 24 */
async function wakeKing(page) {
  await place(page, await roomX(page, 30));
  need('บอสตื่น', await until(page, awake, 30));
  await place(page, await roomX(page, 24));
}

/** ปลุกบอส แล้วพักท่าโจมตีไว้ */
async function wakeCalm(page) {
  await wakeKing(page);
  await setBoss(page, { rest: FAR });
}

/** จัดฉากบอสโกรธ โล่แตก ใกล้แพ้ พร้อมลูกไฟ คลื่น และฟักทองที่บอสเรียกออกมาจริง */
async function almostDead(page) {
  await wakeCalm(page);
  await setBoss(page, { angered: true, hp: 1, shield: null, openT: FAR, act: 'windCall', actT: 0.01 });
  need('บอสเรียกฟักทอง', await until(page, g => g.enemies.some(e => e.summoned), 5));
  await page.evaluate(() => {
    const g = CQ.debug.game, k = g.boss;
    k.rest = 1e9;
    g.player.invuln = 1e9;
    g.fires.push({ x: k.x - 60, y: k.y - 60, vx: 0, vy: 0, r: 8, kind: 'ghost', t: 0, life: 60 });
    g.waves.push({ x: k.x + k.w, y: k.y + k.h, dir: 1, dist: 0, t: 0 });
  });
}

async function menuScene(browser, tag) {
  const old = { time: 61, deaths: 0 };
  const store = {
    'coinquest.best.v3': JSON.stringify(old), 'coinquest.timed.best.v1.bobo': JSON.stringify({ coins: 11 }),
    'coinquest.forest.best.v2.normal.bobo': JSON.stringify({ time: 62 }), 'coinquest.forest.best.v1.timed.bobo': JSON.stringify({ coins: 12 }),
    'coinquest.castle.best.v2.normal.bobo': JSON.stringify({ time: 63 }), 'coinquest.castle.best.v1.timed.bobo': JSON.stringify({ coins: 13 }),
    'coinquest.haunted.best.v2.normal.bobo': JSON.stringify({ time: 64 }), 'coinquest.haunted.best.v1.timed.bobo': JSON.stringify({ coins: 14 })
  };
  const { context, page, errors } = await openMenu(browser, { store });
  const desc = await page.locator('#desc-normal').textContent();
  check(tag + 'menu says beat the boss and collect 45', desc === 'ชนะบอสและเก็บครบ 45 เหรียญ', desc);
  const tip = await page.locator('#btn-timed').getAttribute('title');
  check(tag + 'timed tooltip counts 45', tip === 'ใช้เหรียญชุดเดียวกับโหมดปกติ 45 เหรียญ', tip);
  const lines = {};
  for (const st of ['haunted', 'castle', 'forest', 'grassland']) {
    await page.locator('.stage-' + st).click();
    lines[st] = [await page.locator('#best-normal').textContent(), await page.locator('#best-timed').textContent()];
  }
  check(tag + 'old Stage 4 records are not shown', lines.haunted.join('') === '', lines);
  check(tag + 'stages 1-3 still read their old record keys', JSON.stringify([lines.grassland, lines.forest, lines.castle]) === JSON.stringify([1, 2, 3].map(n => ['ดีที่สุด 01:0' + n + '.0', 'ดีที่สุด 1' + n + ' เหรียญ'])), lines);
  await page.locator('.stage-castle').click();
  await page.locator('#btn-normal').click();
  await step(page, 5);
  const castle = await page.evaluate(() => { const g = CQ.debug.game, B = CQ.Boss.BOSS; return g.boss.hp === B.HP && g.boss.w === B.W && !('shield' in g.boss); });
  check(tag + 'castle still builds the turtle boss', castle);
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

/** โหม่งสวิตช์: Mew จากพื้นด้วยกระโดด 2 ชั้น ตัวอื่นขึ้นแท่นก่อน (col = ช่องซ้ายสุดของแท่นใต้สวิตช์) */
async function bonk(page, id, col, want) {
  if (id === 'mew') {
    await walkTo(page, await roomX(page, col + 1.5));
    const from = await read(page);
    need('ยืนบนพื้นก่อนกระโดด', from.feet === 14 * 32);
    await hold(page, ['Space'], g => g.player.vy > -80 && !g.player.onGround, 40);
    await step(page, 1);
    return hold(page, ['Space'], (g, want) => g.lv.sw === want, 60, want);
  }
  await mount(page, col);
  return hold(page, ['Space'], (g, want) => g.lv.sw === want, 60, want);
}

async function shieldScene(browser, tag, id) {
  const { context, page, errors } = await openFight(browser, { id });
  const dmg = await page.evaluate(() => CQ.debug.game.char.shot.damage);
  const g0 = await page.evaluate(() => ({ goal: CQ.debug.game.goal, w: CQ.debug.game.boss.w, kw: CQ.PumpkinKing.KING.W, id: CQ.debug.game.char.id }));
  check(tag + 'goal is 45 and the boss is the king', g0.goal === 45 && g0.w === g0.kw && g0.id === id, g0);

  // เดินเข้าไปจนบอสตื่น
  await place(page, await roomX(page, 19));
  const woke = await hold(page, ['ArrowRight'], awake, 240);
  let s = await read(page);
  check(tag + 'walking in wakes the king with the opposite shield', woke && s.sw === 'purple' && s.boss.shield === 'orange' && s.boss.hp === 46, s.boss);
  check(tag + 'wake message', await said(page, MSG.wake) === 1);
  await setBoss(page, { rest: FAR });

  // ยิงโดนโล่
  const blocked = await hold(page, ['KeyX'], () => window.__sfx.filter(x => x === 'shieldBlock').length >= 3, 600);
  s = await read(page);
  check(tag + 'shield blocks KeyX shots with a sound', blocked && s.boss.hp === 46, s.boss);
  check(tag + 'block message appears only once', await said(page, MSG.block) === 1);
  await until(page, g => g.shots.length === 0, 240);

  const sides = [['purple platform', 6, 'orange', 'purple'], ['orange platform', 14, 'purple', 'orange']];
  if (id === 'mew') sides.reverse(); // Mew โหม่งจากพื้นใต้แท่นที่โปร่งอยู่
  for (let i = 0; i < 2; i++) {
    const [name, col] = sides[i], want = i === 0 ? 'orange' : 'purple';
    const before = await read(page);
    const breaks = await heard(page, 'shieldBreak');
    const flipped = await bonk(page, id, col, want);
    s = await read(page);
    check(tag + 'keyboard bonk under the ' + name + ' switch breaks the ' + want + ' shield', flipped && before.boss.shield === want && s.boss.shield === null && s.boss.openT > 5.9 && s.boss.stunT > 1.4, { before: before.boss, after: s.boss });
    check(tag + 'shield break sound and message (' + want + ')', await heard(page, 'shieldBreak') === breaks + 1 && await said(page, MSG.open) === i + 1);
    const t0 = s.time;
    need('ลงยืน', await until(page, g => g.player.onGround, 120));
    s = await read(page);
    check(tag + 'player is not left inside a block after the switch (' + want + ')', s.pending === 0, s);
    // วิ่งไปยิงด้วยคีย์บอร์ดก่อนโล่กลับ
    await walkTo(page, (await read(page)).boss.x - 190);
    const hit = await hold(page, ['KeyX'], (g, hp) => g.boss.hp < hp, 200, before.boss.hp);
    s = await read(page);
    check(tag + 'KeyX lowers the king HP while the shield is down (' + want + ')', hit && s.boss.hp === before.boss.hp - dmg, s.boss);
    const back = await until(page, g => g.boss.shield !== null, 400);
    s = await read(page);
    check(tag + 'shield returns after 6 s in the opposite colour (' + want + ')', back && Math.abs(s.time - t0 - 6) < 0.05 && s.boss.shield !== s.sw && await heard(page, 'shieldUp') === i + 1, { dt: s.time - t0, shield: s.boss.shield, sw: s.sw });
  }
  if (id === 'aclaire') {
    await place(page, (await read(page)).boss.x - 60);
    const guarded = await hold(page, ['ArrowRight'], g => g.player.guard === 0, 200);
    s = await read(page);
    check(tag + 'Aclaire guard absorbs the first touch', guarded && s.hp === 5 && s.invuln > 4.9, s);
  }
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

/** เดินจากเช็กพอยต์หน้าห้อง 7 ด้วยปุ่มจริง: เฟรมที่บอสตื่นต้องเห็นตัวบอสอย่างน้อยครึ่งตัว (store = สิ่งที่เบราว์เซอร์จำไว้จากครั้งก่อน) */
async function wakeScene(browser, tag, { size, store }) {
  const seen = {};
  for (const id of ['bobo', 'mew', 'aclaire']) {
    const { context, page, errors } = await openFight(browser, { id, size, store });
    await place(page, await page.evaluate(() => { const c = CQ.debug.game.lv.checkpoints; return (c[c.length - 1].tx + 0.5) * CQ.PHYS.T; }));
    await step(page, 120); // กล้องตามมาถึงเช็กพอยต์
    need('บอสหลับอยู่', (await read(page)).boss.state === 'sleep');
    const woke = await hold(page, ['ArrowRight'], awake, 600);
    seen[id] = await page.evaluate(() => {
      const r = CQ.debug.renderer, k = CQ.debug.game.boss;
      const part = (at, len, cam, view) => Math.max(0, Math.min(at + len, cam + view) - Math.max(at, cam)) / len;
      return part(k.x, k.w, r.cam.x, r.viewW) * part(k.y, k.h, r.cam.y, r.viewH);
    });
    check(tag + id + ' runs in from the checkpoint and sees at least half of the king when he wakes', woke && seen[id] >= 0.5, seen[id]);
    check(tag + id + ' no console/page errors', errors.length === 0, errors);
    await context.close();
  }
  console.log('      ' + tag + 'part of the king on screen when he wakes: ' + Object.entries(seen).map(([id, v]) => id + ' ' + Math.round(v * 100) + '%').join(', '));
}

/** หมุนจอ แล้วรอจนเกมวัดจอเสร็จทั้งสองครั้ง (ตอน resize และ 200 ms หลัง orientationchange) */
async function turn(page, w, h) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForFunction(w => CQ.debug.renderer.canvas.width === w * CQ.debug.renderer.dpr, w, { polling: 50 });
  await page.waitForTimeout(300);
  await step(page, 2);
}

/** มือถือแนวตั้ง: เข้าสเตจทางไหนก็ต้องได้การซูม (ค่าที่ renderer.resize คำนวณ) เท่ากับคนที่เปิดเกมครั้งแรกแล้วเลือกสเตจเอง */
async function zoomScene(browser, tag) {
  const size = { w: 390, h: 844, touch: true, dpr: 2 }, zoom = {};
  const cases = {
    'stage 4 picked': {},
    'stage 4 remembered': { store: remembered('haunted') },
    'stage 4 turned sideways and back': { turned: true },
    'stage 3 picked': { stage: 'castle' },
    'stage 3 remembered': { stage: 'castle', store: remembered('castle') },
    'stage 1 picked': { stage: 'grassland' },
    'stage 1 after a visit to stage 4': { stage: 'grassland', store: remembered('haunted') }
  };
  for (const [name, o] of Object.entries(cases)) {
    const { context, page, errors } = await openFight(browser, Object.assign({ size }, o));
    if (o.turned) {
      await turn(page, size.h, size.w);
      await turn(page, size.w, size.h);
    }
    zoom[name] = await page.evaluate(() => CQ.debug.renderer.scale);
    check(tag + name + ' no console/page errors', errors.length === 0, errors);
    await context.close();
  }
  console.log('      ' + tag + 'zoom: ' + Object.entries(zoom).map(([name, z]) => name + ' ' + z.toFixed(2)).join(', '));
  for (const name of Object.keys(cases)) {
    const first = name.slice(0, 7) + ' picked';
    if (name !== first) check(tag + name + ' has the zoom of ' + first, zoom[name] === zoom[first], zoom);
  }
}

async function damageScene(browser, tag) {
  const { context, page, errors } = await openFight(browser, { id: 'bobo' });
  await wakeCalm(page);
  const heal = () => page.evaluate(() => { const p = CQ.debug.game.player; p.hp = 5; p.invuln = 0; });
  let s;

  // ชนตัวบอส: เดินเข้าหาบอสตลอด เสียขีดที่สองได้หลังอมตะหมดเท่านั้น
  await place(page, (await read(page)).boss.x - 40);
  await heal();
  const chase = (g, hp) => g.player.hp <= hp ? null : [g.player.x + g.player.w / 2 < g.boss.x + g.boss.w / 2 ? 'ArrowRight' : 'ArrowLeft'];
  const t1 = await steer(page, chase, 120, 4);
  const a = await read(page);
  const t2 = await steer(page, chase, 400, 3);
  const b = await read(page);
  check(tag + 'touching the king costs 1 HP at a time, 1.5 s apart', t1 && t2 && a.hp === 4 && b.hp === 3 && Math.abs(a.invuln - 1.5) < 0.02 && b.time - a.time >= 1.48 && b.time - a.time < 3, { a, b });

  // ลูกไฟผี 3 ลูกจากท่าจริง
  await place(page, await roomX(page, 22));
  await until(page, g => g.player.onGround && g.player.vx === 0, 60);
  await heal();
  await setBoss(page, { act: 'windFire', actT: 0.05 });
  const spat = await until(page, g => g.fires.length === 3, 20);
  await setBoss(page, { rest: FAR });
  const burned = await until(page, g => g.player.hp < 5, 300);
  s = await read(page);
  check(tag + 'ghost fire costs 1 HP', spat && burned && s.hp === 4 && s.invuln > 1.45, s);
  await until(page, g => g.fires.length === 0, 400);

  // ทุบพื้นจริง: ลงแล้วเกิดคลื่นสองทาง
  await place(page, await roomX(page, 22));
  await until(page, g => g.player.onGround && g.player.vx === 0, 60);
  await heal();
  await setBoss(page, { act: 'windSlam', actT: 0.05 });
  const slam = await until(page, g => g.waves.length === 2, 120);
  await setBoss(page, { rest: FAR });
  check(tag + 'slam makes two waves with a sound', slam && await heard(page, 'kingSlam') === 1);
  const washed = await until(page, g => g.player.hp < 5, 200);
  s = await read(page);
  check(tag + 'slam wave costs 1 HP', washed && s.hp === 4 && s.invuln > 1.45, s);
  check(tag + 'waves end by themselves', await until(page, g => g.waves.length === 0, 200) && (await read(page)).hp === 4);

  // ทุบพื้นจริงใส่ผู้เล่นที่แท่นส้ม: คลื่นกวาดผ่านจุดเดียวกัน ยืนบนพื้นใต้แท่นโดน ยืนบนแท่นไม่โดน
  for (const [name, row, want] of [['floor under the orange platform', 14, 4], ['orange platform', 11, 5]]) {
    await page.evaluate(() => CQ.Switches.setState(CQ.debug.game.lv, 'orange', []));
    await place(page, await roomX(page, 15.5), row);
    await step(page, 1); // โล่ส้มแตกในเฟรมนี้
    need('บอสหายมึน', await until(page, g => g.player.onGround && g.player.vx === 0 && g.boss.act === 'idle' && g.boss.stunT === 0, 120));
    await heal();
    await setBoss(page, { count: 2, rest: 0 });
    need('บอสทุบพื้น', await until(page, g => g.waves.length === 2, 120));
    await setBoss(page, { rest: FAR });
    const swept = await until(page, (g, x) => g.waves.some(w => { const b = CQ.PumpkinKing.waveBox(w); return w.dir < 0 && b.x + b.w < x; }), 120, await roomX(page, 15.5) - 10);
    await until(page, g => g.waves.length === 0, 120);
    s = await read(page);
    check(tag + 'a real slam wave passing a player on the ' + name + ' leaves ' + want + ' HP', swept && s.hp === want, { swept, s });
  }
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

async function summonScene(browser, tag) {
  const { context, page, errors } = await openFight(browser, { id: 'bobo' });
  await wakeCalm(page);
  await setBoss(page, { angered: true, hp: 20, shield: 'orange' });
  const bad = await page.evaluate(() => {
    const g = CQ.debug.game, k = g.boss, p = g.player, T = CQ.PHYS.T, room = g.lv.rooms[g.lv.rooms.length - 1], bad = [];
    let n = 0;
    for (const kx of [k.minX, (k.minX + k.maxX) / 2, k.maxX]) {
      for (let px = (room.tx0 + 2) * T; px < (room.tx1 + 1) * T - 10; px += 20) {
        g.enemies = g.enemies.filter(e => !e.summoned);
        Object.assign(k, { x: kx, walkTo: kx, act: 'windCall', actT: 0.001, rest: 1e9 });
        Object.assign(p, { x: px - p.w / 2, y: 14 * T - p.h, vx: 0, vy: 0, invuln: 1e9 });
        window.__step(1);
        const list = g.enemies.filter(e => e.summoned), e = list[0];
        const cx = e && e.x + e.w / 2, d = e && Math.abs(cx - p.x - p.w / 2), kc = k.x + k.w / 2;
        // โผล่ชิดข้างบอสเสมอ ยกเว้นผู้เล่นทับตัวบอสจนทั้งสองข้างใกล้เกินไป
        const beside = Math.abs(Math.abs(cx - kc) - 60) < 2 || Math.abs(px - kc) < 70;
        n++;
        if (list.length !== 1 || e.kind !== 'phop' || e.x < room.tx0 * T || e.x + e.w > (room.tx1 + 1) * T || Math.abs(e.y + e.h - 14 * T) > 1 || d < 4 * T - 1 || !beside) bad.push({ kx, px, x: cx, d, count: list.length });
      }
    }
    return { n, bad: bad.slice(0, 5) };
  });
  check(tag + 'summoned pumpkins appear beside the king on the room floor, 4+ tiles from the player', bad.n > 150 && bad.bad.length === 0, bad);
  check(tag + 'summon plays the laugh', await until(page, g => { g.boss.count = 2; g.boss.rest = 0; return g.boss.act === 'windCall'; }, 200) && await heard(page, 'kingLaugh') > 0);

  // ปล่อยบอสโกรธสู้เอง 40 วินาที
  const run = await page.evaluate(() => {
    const g = CQ.debug.game, seen = new Set();
    let most = 0;
    g.enemies = g.enemies.filter(e => !e.summoned);
    g.boss.rest = 0;
    for (let i = 0; i < 2400; i++) {
      g.player.invuln = 1e9;
      window.__step(1);
      const live = g.enemies.filter(e => e.summoned && !e.dead);
      live.forEach(e => seen.add(e));
      most = Math.max(most, live.length);
    }
    return { most, seen: seen.size };
  });
  check(tag + 'never more than 2 summoned pumpkins alive', run.most === 2 && run.seen === 2, run);

  // ฟักทองที่บอสเรียกทับแท่นที่โปร่งอยู่ตอนสลับ: บล็อกรอจนตัวพ้นก่อนจึงทึบ
  const pend = await page.evaluate(() => {
    const g = CQ.debug.game, T = CQ.PHYS.T, tx = g.lv.rooms[g.lv.rooms.length - 1].tx0 + 15, i = 11 * g.lv.w + tx;
    const e = g.enemies.find(e => e.summoned);
    CQ.Switches.setState(g.lv, 'purple', []);
    Object.assign(e, { x: tx * T + 2, y: 11 * T + 2, vx: 0, vy: 0, onGround: false });
    Object.assign(g.player, { x: (tx - 1) * T + 38, y: 8 * T + 12, vx: 0, vy: -300 });
    g.swCD = 0;
    for (let n = 0; n < 6 && g.lv.sw === 'purple'; n++) window.__step(1);
    const held = g.lv.sw === 'orange' && g.lv.swPending.has(i);
    for (let n = 0; n < 60; n++) window.__step(1);
    return { held, solidLater: CQ.World.isSolid(g.lv, tx, 11), feet: e.y + e.h };
  });
  check(tag + 'a switch does not trap a summoned pumpkin in a block', pend.held && pend.solidLater && pend.feet > 12 * 32, pend);
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

/** บอสต้องกลับไปหลับเหมือนเริ่มใหม่ และไม่มีของค้าง */
const fresh = s => s.boss.state === 'sleep' && s.boss.hp === 46 && s.boss.shield === null && !s.boss.angered && !s.defeated && s.fires === 0 && s.waves === 0 && s.summoned === 0;

async function resetScene(browser, tag) {
  const { context, page, errors } = await openFight(browser, { id: 'bobo' });
  // แตะเช็กพอยต์หน้าห้องด้วยการเดินจริง
  await place(page, await roomX(page, -4.5));
  await walkTo(page, await roomX(page, -2.5));
  const cp = await page.evaluate(() => { const g = CQ.debug.game, c = g.lv.checkpoints; return { tx: c[c.length - 1].tx, room: g.lv.rooms[g.lv.rooms.length - 1].tx0, saved: g.respawn.tx }; });
  check(tag + 'checkpoint before room 7 is saved', cp.tx === cp.room - 3 && cp.saved === cp.tx, cp);

  // Simulate missing the flag on a high jump and landing beyond the doorway.
  await page.evaluate(() => {
    const g = CQ.debug.game;
    g.checkpoints[g.checkpoints.length - 1].active = false;
    g.respawn.tx = g.lv.start.tx;
  });
  await place(page, await roomX(page, 0.5), 12);
  await step(page, 2);
  check(tag + 'skipping the flag still saves the entrance', await page.evaluate(() => CQ.debug.game.respawn.tx) === cp.tx);
  await walkTo(page, await roomX(page, 4.5));
  for (const how of ['menu', 'death']) {
    await almostDead(page);
    await setBoss(page, { hp: 20 });
    const before = await read(page);
    need('มีลูกไฟ คลื่น และฟักทองก่อนรีเซ็ต', before.fires > 0 && before.waves > 0 && before.summoned > 0 && before.boss.hp === 20);
    if (how === 'menu') {
      await page.evaluate(() => { CQ.debug.game.player.hp = 3; });
      await page.keyboard.press('KeyP');
      await page.locator('#btn-checkpoint').click();
    } else {
      await page.evaluate(() => { const p = CQ.debug.game.player; p.hp = 1; p.invuln = 0; });
      need('ตาย', await hold(page, ['ArrowRight'], g => g.deathAnim !== null, 300));
      need('เกิดใหม่', await until(page, g => g.deathAnim === null, 120));
    }
    await step(page, 2);
    const s = await read(page);
    check(tag + how + ' reset: king asleep at 46 HP, no fires, waves or summoned pumpkins', fresh(s) && Math.abs(s.x - cp.tx * 32 - 16) < 2, s);
    if (how === 'menu') check(tag + 'returning to the checkpoint is not a death and keeps HP', s.deaths === before.deaths && s.hp === 3, s);
    else check(tag + 'dying counts once and refills HP', s.deaths === before.deaths + 1 && s.hp === 5, s);
    await step(page, 120);
    check(tag + how + ' reset: king stays asleep at the checkpoint', fresh(await read(page)));
  }
  // หลังรีเซ็ต = ไฟต์ใหม่ ข้อความโล่กันกระสุนบอกอีกครั้ง
  for (let i = 1; i <= 2; i++) {
    await wakeCalm(page);
    const n = await said(page, MSG.block);
    await hold(page, ['ArrowRight', 'KeyX'], g => window.__sfx.filter(x => x === 'shieldBlock').length >= 2, 120);
    check(tag + 'block message is told again in a new fight (' + i + ')', await said(page, MSG.block) === n + 1);
    await page.evaluate(() => { window.__sfx.length = 0; });
    await page.keyboard.press('KeyP');
    await page.locator('#btn-checkpoint').click();
    await step(page, 2);
  }
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

async function lateDeathScene(browser, tag) {
  const { context, page, errors } = await openFight(browser, { id: 'bobo' });
  await almostDead(page);
  need('บอสแพ้', await hold(page, ['ArrowRight', 'KeyX'], g => g.boss.dead, 300));
  const down = await read(page);
  check(tag + 'defeat clears fires, waves and summoned pumpkins', down.defeated && down.fires === 0 && down.waves === 0 && down.summoned === 0, down);
  check(tag + 'defeat message', await said(page, MSG.down) === 1);
  // ลูกไฟผี (เหมือนของฟักทองยิงไฟ) โดนผู้เล่นที่เหลือ 1 ขีดระหว่างบอสระเบิด
  await page.evaluate(() => {
    const g = CQ.debug.game, p = g.player;
    p.hp = 1; p.invuln = 0;
    g.fires.push({ x: p.x + p.w / 2, y: p.y + 14, vx: 0, vy: 0, r: 8, kind: 'ghost', t: 0, life: 5 });
  });
  need('ตาย', await until(page, g => g.deathAnim !== null, 10));
  const mid = await read(page);
  check(tag + 'player dies while the king is exploding', mid.boss.dead && !mid.boss.dropped && mid.deaths === 1 && mid.coins === 0, mid);
  need('เกิดใหม่', await until(page, g => g.deathAnim === null, 120));
  const dropped = await until(page, g => g.boss.dropped, 120);
  await step(page, 300);
  const s = await read(page);
  check(tag + 'king does not come back and drops 5 coins', dropped && s.boss.dead && s.defeated && s.coins === 5, s);
  check(tag + 'coins drop exactly once', (await said(page, 'ได้เหรียญจากบอส 5 เหรียญ! เก็บให้ครบ')) === 1);
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

/** ผู้เล่นที่เหลือ 1 ขีดโดนคลื่นทุบพื้นจริง: คลื่นต้องหายจากจอตั้งแต่เฟรมแรกของท่าพลาด ไม่ค้างนิ่งบนพื้นจนเกิดใหม่ */
async function fallScene(browser, tag) {
  const { context, page, errors } = await openFight(browser, { id: 'bobo' });
  await wakeCalm(page);
  await place(page, await roomX(page, 22));
  await page.evaluate(() => { Object.assign(CQ.debug.game.player, { hp: 1, invuln: 0 }); });
  await setBoss(page, { act: 'windSlam', actT: 0.05 });
  const s = await page.evaluate(() => {
    const g = CQ.debug.game, r = CQ.debug.renderer, draw = r.drawWave;
    let n = 0;
    r.drawWave = function () { n++; return draw.apply(this, arguments); };
    // จำนวนคลื่นที่เกมวาดในแต่ละเฟรม จนกว่าท่าพลาดจะเริ่ม (false) หรือจบ (true)
    const play = falling => {
      const drawn = [];
      for (let i = 0; i < 300 && (g.deathAnim !== null) === falling; i++) { n = 0; window.__step(1); drawn.push(n); }
      return drawn;
    };
    const alive = play(false), first = alive.pop();
    return { deaths: g.deaths, before: alive.pop(), first: first, rest: play(true), back: g.deathAnim === null };
  });
  need('ตายตอนมีคลื่นบนพื้น', s.deaths === 1 && s.before > 0);
  check(tag + 'no wave is drawn in the first frame of the fall', s.first === 0, { before: s.before, first: s.first });
  check(tag + 'no wave is drawn until the hero is back', s.back && s.rest.length > 60 && s.rest.every(n => n === 0), { frames: s.rest.length, most: Math.max(...s.rest) });
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

/**
 * Bobo เริ่มชิดผนังขวาหลังบอสที่ตื่นแล้ว: เดินซ้ายเมื่อมีช่อง ลอดใต้ตอนบอสลอย หรือกระโดดข้ามตอนบอสยืน
 * ยอมเจ็บได้ แต่ต้องออกมาก่อนพลังหมด เล่นหลาย seed เพราะบอสเดินสุ่ม
 */
async function behindScene(browser, tag) {
  const { context, page, errors } = await openFight(browser, { id: 'bobo' });
  // slam = บอสโกรธและกำลังจะทุบพื้นใส่ผู้เล่นทันที
  for (const [seed, slam] of [[1, false], [7, false], [42, true], [1224, true], [90210, true]]) {
    await page.keyboard.press('KeyP');
    await page.locator('#btn-restart').click();
    await page.evaluate(seed => window.__seed(seed), seed);
    await wakeKing(page);
    await place(page, await page.evaluate(() => CQ.debug.game.lv.w * 32 - CQ.debug.game.player.w / 2));
    if (slam) await setBoss(page, { hp: 20, angered: true, count: 1, rest: 0 });
    const start = await read(page);
    need('บอสอยู่ซ้ายของผู้เล่น', start.boss.x + start.boss.w < start.x);
    const out = await steer(page, g => {
      const p = g.player, k = g.boss;
      if (g.deaths || p.x + p.w < k.x) return null;
      const under = k.floorY - k.y > 34; // บอสลอยสูงพอให้ลอด
      const gap = p.x - (k.x + k.w);     // ระยะจากหลังบอส
      if (under) return ['ArrowLeft'];
      if (!p.onGround) return p.vy < 0 ? ['ArrowLeft', 'Space'] : ['ArrowLeft'];
      if (k.act !== 'air' && gap < 34) return ['ArrowLeft', 'Space']; // ชิดหลังบอส: กระโดดข้าม
      return gap > 40 ? ['ArrowLeft'] : [];
    }, 1200);
    const end = await read(page);
    check(tag + 'Bobo gets out from behind the king alive (seed ' + seed + (slam ? ', slam' : '') + ')', out && end.deaths === 0 && end.hp > 0 && end.x < end.boss.x, end);
    console.log('      [behind] seed ' + seed + ': ' + (end.time - start.time).toFixed(1) + ' s, HP ' + end.hp + '/5');
  }
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

/** ทุกอย่างของไฟต์ที่ต้องไม่ขยับระหว่างหยุดเกม */
const frozenFight = () => {
  const g = CQ.debug.game, k = g.boss, p = g.player;
  return JSON.stringify({
    time: g.time, boss: [k.state, k.t, k.x, k.y, k.hp, k.shield, k.openT, k.stunT, k.act, k.actT, k.rest],
    fires: g.fires.map(f => [f.x, f.y, f.t]), waves: g.waves.map(w => [w.x, w.dist, w.t]), player: [p.x, p.y, p.hp]
  });
};

const setHidden = (page, hidden) => page.evaluate(hidden => {
  if (hidden) Object.defineProperty(document, 'hidden', { value: true, configurable: true });
  else delete document.hidden;
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);

async function pauseScene(browser, tag) {
  const { context, page, errors } = await openFight(browser, { id: 'bobo' });
  await wakeCalm(page);
  await setBoss(page, { act: 'windSlam', actT: 0.05 });
  need('บอสลอย', await until(page, g => g.boss.act === 'air', 20));
  // โล่แตกอยู่ (กำลังนับเวลา) และมีลูกไฟกับคลื่นค้างบนจอ
  await page.evaluate(() => {
    const g = CQ.debug.game, k = g.boss;
    Object.assign(k, { shield: null, openT: 5 });
    g.player.invuln = 1e9;
    g.fires.push({ x: k.x - 60, y: k.y - 40, vx: -20, vy: 0, r: 8, kind: 'ghost', t: 0, life: 60 });
    g.waves.push({ x: k.x - 20, y: k.floorY + k.h, dir: -1, dist: 0, t: 0 });
  });
  for (const how of ['key', 'hidden tab']) {
    const before = await page.evaluate(frozenFight);
    if (how === 'key') await page.keyboard.press('KeyP');
    else await setHidden(page, true);
    await step(page, 180);
    const held = await page.evaluate(() => ({ t: CQ.debug.game.boss.t, state: CQ.debug.state }));
    const snap = await page.evaluate(frozenFight);
    check(tag + '3 s pause (' + how + ') freezes the king', held.state === 'paused' && snap === before, { before, snap, held });
    if (how === 'hidden tab') {
      // กลับมาที่แท็บ: ยังหยุดอยู่จนกว่าผู้เล่นจะกดเล่นต่อ
      await setHidden(page, false);
      await step(page, 180);
      const back = await page.evaluate(() => CQ.debug.state);
      check(tag + 'coming back to the tab stays on the pause screen with the fight unchanged', back === 'paused' && await page.locator('#btn-resume').isVisible() && await page.evaluate(frozenFight) === before, back);
    }
    await page.keyboard.press('KeyP');
    await step(page, 1);
    const after = await page.evaluate(() => ({ t: CQ.debug.game.boss.t, state: CQ.debug.state }));
    check(tag + 'resume (' + how + ') continues without a time jump', after.state === 'playing' && after.t > held.t && after.t - held.t < 0.04, { held, after });
  }
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

async function winScene(browser, tag, mode) {
  const old = { 'coinquest.haunted.best.v2.normal.bobo': '{"time":9,"deaths":0}', 'coinquest.haunted.best.v1.timed.bobo': '{"coins":40,"left":99}' };
  const { context, page, errors } = await openFight(browser, { id: 'bobo', mode, store: old, custom: false });
  check(tag + 'goal is 45', await page.evaluate(() => CQ.debug.game.goal) === 45);
  // จัดฉาก: เก็บเหรียญนอกห้องบอสไว้แล้ว
  await page.evaluate(() => { const g = CQ.debug.game; g.coins.forEach(c => { if (!c.boss) { c.taken = true; g.collected++; } }); });
  // ผ่านครึ่งพลังจริงหนึ่งครั้งก่อน
  await wakeCalm(page);
  await setBoss(page, { shield: null, openT: FAR, hp: 24 });
  need('โกรธ', await hold(page, ['ArrowRight', 'KeyX'], g => g.boss.angered, 300));
  let s = await read(page);
  check(tag + 'half HP makes the king angry and shielded', s.boss.hp === 23 && s.boss.shield !== null && await said(page, MSG.angry) === 1, s.boss);
  await almostDead(page);
  need('บอสแพ้', await hold(page, ['ArrowRight', 'KeyX'], g => g.boss.dead, 300));
  need('เหรียญออก', await until(page, g => g.boss.dropped, 120));
  await step(page, 60);
  // เก็บเหรียญบอสด้วยคีย์บอร์ด
  need('เก็บครบ', await steer(page, g => {
    if (CQ.debug.state !== 'playing') return null;
    const p = g.player, x = p.x + p.w / 2;
    const c = g.coins.filter(c => !c.taken).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
    const keys = c.x > x + 6 ? ['ArrowRight'] : c.x < x - 6 ? ['ArrowLeft'] : [];
    if (c.y < p.y - 8 && Math.abs(c.x - x) < 40 && (p.onGround || p.vy < 0)) keys.push('Space');
    return keys;
  }, 1500));
  need('หน้าสรุปผล', await until(page, () => CQ.debug.state === 'won', 200));
  const sub = await page.locator('#win-sub').textContent();
  check(tag + 'result screen says the boss was beaten', sub.includes('ปราบบอส'), sub);
  const saved = await page.evaluate(() => Object.assign({}, localStorage));
  const key = mode === 'timed' ? 'coinquest.haunted.best.v2.timed.bobo' : 'coinquest.haunted.best.v3.normal.bobo';
  const rec = JSON.parse(saved[key] || 'null');
  check(tag + 'record saved at ' + key, !!rec && (mode === 'timed' ? rec.coins === 45 : rec.time > 0), rec);
  check(tag + 'daily record uses the same version', !!saved[key.replace('.best.', '.daily.')]);
  check(tag + 'old v2/v1 records are untouched', Object.keys(old).every(k => saved[k] === old[k]));
  const mine = Object.keys(saved).filter(k => k.startsWith('coinquest.haunted.')).length;
  check(tag + 'no other Stage 4 record keys are written', mine === 4, Object.keys(saved));
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, 'fight-win-' + mode + '.png') });

  await step(page, 60);
  await page.locator('#btn-again').click();
  await step(page, 5);
  s = await read(page);
  check(tag + 'replay starts with a sleeping king at full HP', s.state === 'playing' && fresh(s) && s.coins === 0 && s.deaths === 0, s);
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

async function fight(browser) {
  const scenes = [
    ['menu', menuScene], ['bobo', shieldScene, 'bobo'], ['mew', shieldScene, 'mew'], ['aclaire', shieldScene, 'aclaire'],
    ['damage', damageScene], ['summon', summonScene], ['reset', resetScene], ['late death', lateDeathScene],
    ['fall', fallScene], ['behind', behindScene], ['pause', pauseScene], ['win normal', winScene, 'normal'], ['win timed', winScene, 'timed']
  ];
  await runScenes(browser, scenes);
  const wake = (size, name, store) => ['wake ' + size.w + 'x' + size.h + name, wakeScene, { size, store }];
  await runScenes(browser, WAKE_SIZES.map(size => wake(size, '')).concat(
    WAKE_SIZES.filter(size => size.h > size.w).map(size => wake(size, ' remembered', remembered('haunted'))),
    [['zoom 390x844', zoomScene]]));
}

// ── music ───────────────────────────────────────────────────────
/**
 * ก่อนสคริปต์เกม: AudioContext จำลองที่เวลาเดินเฉพาะตอนเรียก __au.run และจดโน้ตทุกตัวที่เข้า musicBus
 * (gain ตัวที่ 3 ที่ js/audio.js สร้าง) กับไฟล์เพลงทุกไฟล์ที่สั่งเล่นผ่าน <audio>
 */
function fakeAudio() {
  const au = window.__au = { t: 0, log: [], gains: [], timers: new Map(), seq: 0, files: [] };
  window.setInterval = fn => { au.timers.set(++au.seq, fn); return au.seq; };
  window.clearInterval = id => { au.timers.delete(id); };
  au.run = sec => { for (let i = Math.round(sec / 0.05); i > 0; i--) { au.t += 0.05; au.timers.forEach(fn => fn()); } };
  const param = () => ({ value: 1, setValueAtTime(v) { if (this.first === undefined) this.first = v; }, exponentialRampToValueAtTime(v) { if (this.peak === undefined) this.peak = v; } });
  const node = extra => Object.assign({ connect(d) { this.out = d; } }, extra);
  window.AudioContext = function () {
    const ac = { state: 'running', sampleRate: 8000, destination: {}, resume() {} };
    Object.defineProperty(ac, 'currentTime', { get: () => au.t });
    ac.createGain = () => { const g = node({ context: ac, gain: param() }); au.gains.push(g); return g; };
    ac.createBuffer = (c, n) => ({ getChannelData: () => new Float32Array(n) });
    ac.createBufferSource = () => node({ start() {}, stop() {} });
    ac.createBiquadFilter = () => node({ frequency: {} });
    ac.createOscillator = () => {
      const o = node({ frequency: param() });
      o.start = t => { o.t = t; };
      o.stop = () => { if (o.out.out === au.gains[2]) au.log.push({ t: o.t, sig: o.type + ' ' + o.frequency.first.toFixed(2) + ' ' + o.out.gain.peak }); };
      return o;
    };
    return ac;
  };
  HTMLMediaElement.prototype.play = function () { au.files.push(this.getAttribute('src')); return Promise.resolve(); };
}

/**
 * ในหน้าเว็บ: ดึงโน้ตที่สั่งไว้ทั้งหมดออกมา แล้วเทียบว่าเป็นเพลง id ต่อเนื่องตั้งแต่ step from ที่จังหวะปกติ
 * คืน next = step ถัดจากโน้ตสุดท้าย (ใช้ตรวจว่าเล่นต่อจากเดิม)
 */
function takeNotes([id, from]) {
  const CQ = window.CQ, song = CQ.SONGS[id], sec = 60 / song.bpm / 2, au = window.__au;
  const notes = au.log.splice(0), groups = [];
  notes.forEach(n => {
    const last = groups[groups.length - 1];
    if (last && Math.abs(last.t - n.t) < 1e-6) last.sig.push(n.sig); else groups.push({ t: n.t, sig: [n.sig] });
  });
  const want = i => CQ.songStep(song, i % song.steps).map(e => e.type + ' ' + (440 * Math.pow(2, (e.midi - 69) / 12)).toFixed(2) + ' ' + e.vol).sort().join();
  const out = { ok: false, songId: CQ.Audio.songId, n: groups.length, from: from, next: from };
  if (!groups.length) return Object.assign(out, { why: 'no notes' });
  let i = from, first = null;
  for (const g of groups) {
    while (!want(i)) i++;
    if (first === null) first = i;
    const got = g.sig.sort().join(), dt = g.t - groups[0].t - (i - first) * sec;
    if (got !== want(i) || Math.abs(dt) > 1e-6) return Object.assign(out, { why: 'step ' + i, got: got, want: want(i), dt: dt });
    i++;
  }
  return Object.assign(out, { ok: true, next: i, t0: groups[0].t, t1: groups[groups.length - 1].t });
}

/** เดินเวลาเสียง sec วินาที แล้วตรวจว่าเป็นเพลง id ตั้งแต่ step from (คืนผลของ takeNotes) */
async function plays(page, name, id, from, sec) {
  await page.evaluate(s => window.__au.run(s), sec || 3);
  const r = await page.evaluate(takeNotes, [id, from]);
  check(name, r.ok && r.songId === id && r.n >= 4, r);
  return r;
}

/** เดินเวลาเสียงแล้วต้องไม่มีโน้ตเพลงใหม่เลย */
async function silent(page, name) {
  const n = await page.evaluate(() => { window.__au.run(30); return window.__au.log.splice(0).length; });
  check(name, n === 0, n);
}

const songId = page => page.evaluate(() => CQ.Audio.songId);
const tempoNow = page => page.evaluate(() => window.__tempo);

async function openMusic(browser) {
  const h = await openMenu(browser, { init: fakeAudio });
  await h.page.evaluate(() => {
    const set = CQ.Audio.setTempo;
    window.__tempo = 1;
    CQ.Audio.setTempo = m => { window.__tempo = m; set(m); };
  });
  // คลิกเลือกสเตจเป็นการแตะครั้งแรก เพลงเมนูเริ่มในรอบถัดไปของ event loop
  await h.page.waitForFunction(() => window.__au.timers.size === 1);
  return h;
}

async function press(page, id) {
  await page.locator(id).click();
  await step(page, 2);
}
async function pause(page) {
  await page.keyboard.press('KeyP');
  await step(page, 2);
  need('หยุดเกมแล้ว', await page.evaluate(() => CQ.debug.state === 'paused'));
}
/** ยิงนัดสุดท้ายด้วยคีย์บอร์ดจริง */
async function finishKing(page) {
  await setBoss(page, { angered: true, shield: null, openT: FAR, hp: 1 });
  await page.evaluate(() => { CQ.debug.game.player.invuln = 1e9; });
  need('บอสแพ้', await hold(page, ['ArrowRight', 'KeyX'], g => g.boss.dead, 300));
  await step(page, 2);
}
const lateNote = (before, after) => after.t0 > before.t1;

async function musicFlow(browser, tag) {
  const { context, page, errors } = await openMusic(browser);
  const menu = await plays(page, tag + 'title plays the menu song', 'menu', 0);
  await press(page, '#btn-normal');
  let r = await plays(page, tag + 'Stage 4 starts the exploration song at step 0', 'hauntedExplore', 0, 6);
  check(tag + 'starting Stage 4 from the title does not overlap menu notes', r.ok && menu.ok && lateNote(menu, r), { menu: menu.t1, explore: r.t0 });

  await pause(page);
  await silent(page, tag + 'pause is silent');
  await press(page, '#btn-resume');
  r = await plays(page, tag + 'resume continues the exploration song', 'hauntedExplore', r.next);
  check(tag + 'exploration position had advanced', r.next > 20, r.next);

  await pause(page);
  await press(page, '#btn-restart');
  r = await plays(page, tag + 'restart while exploring starts the song over', 'hauntedExplore', 0);

  await wakeCalm(page);
  let b = await plays(page, tag + 'waking the king switches to the boss song at step 0, tempo 1', 'hauntedBoss', 0, 5);
  check(tag + 'boss tempo multiplier is 1', await tempoNow(page) === 1, await tempoNow(page));
  check(tag + 'switching to the boss song does not overlap', b.ok && r.ok && lateNote(r, b), { explore: r.t1, boss: b.t0 });

  await pause(page);
  await silent(page, tag + 'pause in the fight is silent');
  await press(page, '#btn-resume');
  b = await plays(page, tag + 'resume in the fight continues the boss song', 'hauntedBoss', b.next);

  // สลับแท็บระหว่างสู้บอส
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await step(page, 2);
  await silent(page, tag + 'hidden tab is silent');
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  await silent(page, tag + 'coming back stays silent until resume');
  const now = await page.evaluate(() => window.__au.t);
  await press(page, '#btn-resume');
  const burst = await page.evaluate(now => window.__au.log.filter(n => n.t < now || n.t > now + 0.25).length, now);
  check(tag + 'no catch-up burst after a hidden tab', burst === 0, burst);
  b = await plays(page, tag + 'after a hidden tab: same song, same position', 'hauntedBoss', b.next);

  await pause(page);
  await press(page, '#btn-restart');
  await plays(page, tag + 'restart in the fight starts exploration over', 'hauntedExplore', 0);

  await wakeCalm(page);
  await plays(page, tag + 'second fight starts the boss song over', 'hauntedBoss', 0);
  await pause(page);
  await press(page, '#btn-checkpoint');
  r = await plays(page, tag + 'return to checkpoint: exploration song', 'hauntedExplore', 0);
  check(tag + 'king is asleep after returning', await page.evaluate(() => CQ.debug.game.boss.state) === 'sleep');

  // พลาดก่อนชนะ: ลูกไฟโดนผู้เล่นที่เหลือ 1 ขีด
  await wakeCalm(page);
  await plays(page, tag + 'boss song before dying', 'hauntedBoss', 0);
  await page.evaluate(() => {
    const g = CQ.debug.game, p = g.player;
    p.hp = 1; p.invuln = 0;
    g.fires.push({ x: p.x + p.w / 2, y: p.y + 14, vx: 0, vy: 0, r: 8, kind: 'ghost', t: 0, life: 5 });
  });
  need('ตาย', await until(page, g => g.deathAnim !== null, 10));
  need('เกิดใหม่', await until(page, g => g.deathAnim === null, 120));
  await step(page, 2);
  await plays(page, tag + 'after dying: exploration song', 'hauntedExplore', 0);

  await wakeCalm(page);
  b = await plays(page, tag + 'boss song before the last hit', 'hauntedBoss', 0);
  await finishKing(page);
  r = await plays(page, tag + 'king down: exploration song', 'hauntedExplore', 0);
  await pause(page);
  await press(page, '#btn-resume');
  r = await plays(page, tag + 'after the win over the king, pause and resume keep exploration', 'hauntedExplore', r.next);
  await pause(page);
  await press(page, '#btn-checkpoint');
  await plays(page, tag + 'after the king is down, checkpoint return keeps exploration going', 'hauntedExplore', r.next);

  await pause(page);
  await press(page, '#btn-home');
  await plays(page, tag + 'back to title plays the menu song', 'menu', 0);
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

async function musicMute(browser, tag) {
  const { context, page, errors } = await openMusic(browser);
  const vol = () => page.evaluate(() => window.__au.gains[2].gain.value);
  await press(page, '#btn-normal');
  await pause(page);
  await press(page, '#btn-pause-music');
  await press(page, '#btn-resume');
  await page.evaluate(() => window.__au.log.splice(0));
  await wakeCalm(page);
  check(tag + 'muted: waking the king stays silent', await vol() === 0, await vol());
  const b = await plays(page, tag + 'muted: song state still follows to the boss song', 'hauntedBoss', 0);
  await pause(page);
  await press(page, '#btn-pause-music');
  await press(page, '#btn-resume');
  check(tag + 'unmuted: music bus is audible', await vol() > 0, await vol());
  await plays(page, tag + 'unmuted mid-fight gives the boss song', 'hauntedBoss', b.next);
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

/** ออกจากไฟต์กลางคัน และพลาดตอนบอสกำลังระเบิด */
async function musicLeave(browser, tag) {
  const { context, page, errors } = await openMusic(browser);
  await page.evaluate(() => window.__au.log.splice(0)); // โน้ตเพลงเมนูก่อนกดเริ่ม
  await press(page, '#btn-normal');
  await wakeCalm(page);
  const b = await plays(page, tag + 'boss song before leaving', 'hauntedBoss', 0);
  await pause(page);
  // ผู้เล่นค้างหน้าหยุดเกมครู่หนึ่ง โน้ตที่จองล่วงหน้าไว้ก่อนหยุดจึงดังจบก่อนออก
  await page.evaluate(() => window.__au.run(1));
  await press(page, '#btn-home');
  const menu = await plays(page, tag + 'title in the middle of the fight: menu song', 'menu', 0, 6);
  check(tag + 'no boss notes after leaving for the title', b.ok && menu.ok && lateNote(b, menu), { boss: b.t1, menu: menu.t0 });

  await press(page, '#btn-normal');
  await plays(page, tag + 'new game after leaving: exploration at step 0', 'hauntedExplore', 0);
  await wakeCalm(page);
  await plays(page, tag + 'boss song in the new fight', 'hauntedBoss', 0);
  await finishKing(page);
  const r = await plays(page, tag + 'king exploding: exploration song', 'hauntedExplore', 0);
  // ลูกไฟผีโดนผู้เล่นที่เหลือ 1 ขีดก่อนเหรียญออก
  await page.evaluate(() => {
    const g = CQ.debug.game, p = g.player;
    p.hp = 1; p.invuln = 0;
    g.fires.push({ x: p.x + p.w / 2, y: p.y + 14, vx: 0, vy: 0, r: 8, kind: 'ghost', t: 0, life: 5 });
  });
  need('ตาย', await until(page, g => g.deathAnim !== null, 10));
  check(tag + 'player dies while the king is still exploding', await page.evaluate(() => CQ.debug.game.boss.dead && !CQ.debug.game.boss.dropped));
  need('เกิดใหม่', await until(page, g => g.deathAnim === null, 120));
  await step(page, 120);
  await plays(page, tag + 'after dying during the explosion: exploration carries on', 'hauntedExplore', r.next);
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

async function musicWin(browser, tag, mode) {
  const { context, page, errors } = await openMusic(browser);
  const button = mode === 'timed' ? '#btn-timed' : '#btn-normal';
  await page.evaluate(() => window.__au.log.splice(0)); // โน้ตเพลงเมนูก่อนกดเริ่ม
  await press(page, button);
  let r = await plays(page, tag + 'start: exploration at step 0', 'hauntedExplore', 0, 5);
  await pause(page);
  await press(page, '#btn-restart');
  r = await plays(page, tag + 'restart: exploration at step 0', 'hauntedExplore', 0, 5);
  if (mode === 'timed') {
    await wakeCalm(page);
    await plays(page, tag + 'boss song', 'hauntedBoss', 0);
    check(tag + 'tempo 1 in the fight', await tempoNow(page) === 1);
    await page.evaluate(() => { const g = CQ.debug.game; g.time = g.limit - 9; });
    await step(page, 2);
    check(tag + 'last 10 seconds still speed up (1.15), also during the fight', await tempoNow(page) === 1.15, await tempoNow(page));
    await page.evaluate(() => { const g = CQ.debug.game; g.time = g.limit; });
  } else {
    await page.evaluate(() => {
      const g = CQ.debug.game, p = g.player, c = g.coins.find(c => !c.boss);
      g.collected = g.goal - 1;
      c.x = p.x + p.w / 2; c.y = p.y + p.h / 2;
    });
  }
  need('จบเกม', await until(page, () => CQ.debug.state === 'cleared', 30));
  await page.evaluate(() => window.__au.log.splice(0));
  need('หน้าสรุปผล', await until(page, () => CQ.debug.state === 'won', 200));
  await silent(page, tag + 'result screen has no music');
  await step(page, 60);
  await press(page, '#btn-again');
  await plays(page, tag + 'play again: exploration at step 0', 'hauntedExplore', 0);
  check(tag + 'tempo back to 1', await tempoNow(page) === 1, await tempoNow(page));
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

async function musicStages(browser, tag) {
  const { context, page, errors } = await openMusic(browser);
  let menu = await plays(page, tag + 'title plays the menu song', 'menu', 0, 5);
  for (const st of ['grassland', 'forest', 'castle']) {
    const file = await page.evaluate(id => CQ.getStage(id).music, st);
    const files = () => page.evaluate(() => window.__au.files.splice(0));
    await page.locator('.stage-' + st).click();
    await files();
    await press(page, '#btn-normal');
    let got = await files();
    check(tag + st + ' requests its mp3', !!file && JSON.stringify(got) === JSON.stringify([file]), { file, got });
    await silent(page, tag + st + ' plays no synth notes');
    check(tag + st + ' leaves the synth song id alone', await songId(page) === 'menu', await songId(page));
    await pause(page);
    await press(page, '#btn-resume');
    got = await files();
    check(tag + st + ' resume requests the same mp3', JSON.stringify(got) === JSON.stringify([file]), got);
    if (st === 'castle') {
      await page.evaluate(() => { const g = CQ.debug.game; g.boss.state = 'fight'; g.player.invuln = 1e9; });
      await step(page, 2);
      check(tag + 'castle boss keeps tempo 1.12', await tempoNow(page) === 1.12, await tempoNow(page));
    }
    await pause(page);
    await press(page, '#btn-home');
    // เหมือนเดิม: เพลงเมนูเล่นต่อจากที่ค้างไว้เมื่อกลับจากสเตจที่ใช้ mp3
    menu = await plays(page, tag + 'title after ' + st + ': menu song carries on', 'menu', menu.next);
  }
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

async function music(browser) {
  await runScenes(browser, [['flow', musicFlow], ['leave', musicLeave], ['mute', musicMute], ['win normal', musicWin, 'normal'], ['win timed', musicWin, 'timed'], ['stages 1-3', musicStages]]);
}

// ── art ─────────────────────────────────────────────────────────
const dataUrl = key => 'data:image/png;base64,' + fs.readFileSync(path.join(root, SHEETS[key].file)).toString('base64');

/** ในหน้าเว็บ: อ่านชีตจากไฟล์บนดิสก์ (ไม่ผ่านเกม จึงใช้เทียบได้แม้เกมโหลดไฟล์ไม่ได้) เก็บพิกเซลรายช่องไว้ใน __cells */
async function readSheets(urls) {
  window.__cells = {};
  const info = {};
  for (const key in urls) {
    const img = new Image();
    img.src = urls[key];
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.drawImage(img, 0, 0);
    const cells = window.__cells[key] = [], o = info[key] = { w: cv.width, h: cv.height, halfAlpha: 0, margin: 256, bottoms: [] };
    for (let y = 0; y < cv.height; y += 256) for (let x = 0; x < cv.width; x += 256) {
      const d = c.getImageData(x, y, 256, 256).data;
      let bottom = -1;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] !== 0 && d[i + 3] !== 255) o.halfAlpha++;
        if (!d[i + 3]) continue;
        const px = i / 4 % 256, py = Math.floor(i / 1024);
        o.margin = Math.min(o.margin, px, py, 255 - px, 255 - py);
        bottom = py;
      }
      cells.push(d);
      o.bottoms.push(bottom);
    }
  }
  return info;
}

/**
 * ในหน้าเว็บ: ตัวช่วยของ phase art (ใส่ไว้ใน window.__art)
 * look(key, k, time) วาดบอส (key 'king') หรือโล่ ('kingShield') เดี่ยว ๆ ที่ความละเอียดเท่าชีต แล้วบอกว่าตรงกับช่องไหน
 *   โดยวางช่องให้จุด (128,240) ตรงกึ่งกลางฐานบอส และกลับด้านตาม k.face (โล่ไม่กลับ)
 *   score = สัดส่วนของช่องที่ถูกวาดทับ × ความตรงของสีหลังหักการย้อมสี (สีที่วาด ≈ a·สีในชีต + b แยกตามช่องสี) เต็ม 1
 *   extra = พื้นที่ทึบที่วาดเกินเงาตัวของช่องนั้น เทียบกับเงาตัว (เอฟเฟกต์ หรือของที่วาดซ้อนเกินมา)
 */
function artTools() {
  const CQ = window.CQ, PK = CQ.PumpkinKing, r = CQ.debug.renderer, lv = CQ.debug.game.lv, DT = 1 / 120, PAD = 32, N = 256 + 2 * PAD;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const c = cv.getContext('2d', { willReadFrequently: true });
  let sprites = {}, cleared = r.sprites; // แคชสไปรต์ที่สเกล 2 แยกจากของเกม แต่ล้างพร้อมกันเมื่อไฟล์ภาพมาถึง

  /** พิกเซลที่ drawKing/drawKingShield วาดจริง: ช่องของชีตเริ่มที่ (PAD, PAD) */
  function paint(key, k, time) {
    const keep = [r.ctx, r.cx, r.cy, r.S, r.viewW, r.sprites];
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, N, N);
    r.ctx = c; r.S = 2; r.viewW = N / 2;
    if (cleared !== r.sprites) { cleared = r.sprites; sprites = {}; }
    r.sprites = sprites;
    r.cx = Math.round((k.x + k.w / 2) * 2) / 2 - 64 - PAD / 2; r.cy = Math.round((k.y + k.h) * 2) / 2 - 120 - PAD / 2; // กล้องอยู่บนกริดพิกเซลจอเหมือน render
    c.setTransform(2, 0, 0, 2, -r.cx * 2, -r.cy * 2);
    c.imageSmoothingEnabled = true;
    if (key === 'king') r.drawKing(k, time); else r.drawKingShield(k, time);
    [r.ctx, r.cx, r.cy, r.S, r.viewW, r.sprites] = keep;
    return c.getImageData(0, 0, N, N).data;
  }

  function score(d, cell, flip) {
    let both = 0, want = 0, more = 0;
    const s = [0, 1, 2].map(() => ({ x: 0, y: 0, xx: 0, yy: 0, xy: 0 }));
    for (let py = 0; py < 256; py++) for (let px = py & 1; px < 256; px += 2) {
      const i = ((py + PAD) * N + px + PAD) * 4, j = (py * 256 + (flip ? 255 - px : px)) * 4;
      const a = d[i + 3] > 200, b = cell[j + 3] > 0;
      if (b) want++; else if (a) more++;
      if (!a || !b) continue;
      both++;
      for (let q = 0; q < 3; q++) { const o = s[q], x = cell[j + q], y = d[i + q]; o.x += x; o.y += y; o.xx += x * x; o.yy += y * y; o.xy += x * y; }
    }
    if (!both) return { score: 0 };
    let left = 0, all = 0;
    const fit = s.map(o => {
      const xx = o.xx - o.x * o.x / both, yy = o.yy - o.y * o.y / both, xy = o.xy - o.x * o.y / both, a = xx ? xy / xx : 0;
      all += yy; left += yy - a * xy;
      return [a, (o.y - a * o.x) / both];
    });
    return { score: both / want * (all ? 1 - left / all : 0), extra: more / want, fit: fit };
  }

  function look(key, k, time) {
    const d = paint(key, k, time);
    let ink = 0, high = 0, low = -1, best = { cell: null, score: 0 };
    for (let i = 3; i < d.length; i += 4) if (d[i] > 200) { low = Math.floor(i / 4 / N); if (!ink++) high = low; }
    if (ink) window.__cells[key].forEach((cell, n) => { const m = score(d, cell, key === 'king' && k.face < 0); if (m.score > best.score) best = Object.assign(m, { cell: n }); });
    return { cell: best.cell, score: best.score, extra: best.extra, fit: best.fit, ink: ink, top: (high - PAD) / 2 - 120, feet: (low + 1 - PAD) / 2 - 120 }; // top/feet = ขอบบน/ฐานที่วาดเทียบ k.y + k.h (px โลก)
  }

  /** วาดได้ตรงกับตอนไม่มีไฟล์ key ทุกพิกเซลหรือไม่ */
  function byCode(key, k, time) {
    const now = paint(key, k, time), images = r.hauntedImages, img = images[key];
    images[key] = false;
    const code = paint(key, k, time);
    images[key] = img;
    return now.every((v, i) => v === code[i]);
  }

  /** บอสจริงที่ผู้เล่นอยู่ฝั่ง side (-1 ซ้าย, 1 ขวา) เดินด้วย stepKing/hitKing เท่านั้น */
  function start(side) {
    const k = PK.makeKing(lv);
    k.x -= 3 * 32; // กลางเขตเดิน
    const f = { k: k, ev: [], time: 0, ctx: { lv: lv, p: { x: k.x + side * 150 + 34, y: k.y + 56, w: 20, h: 28, dead: false }, fires: [], waves: [], minions: 0 } };
    f.step = () => { f.time += DT; PK.stepKing(k, f.ctx, DT, f.ev); };
    f.wake = () => { f.step(); f.step(); return f; };
    f.break = () => { lv.sw = k.shield; f.step(); return f; };
    f.hit = dmg => PK.hitKing(k, lv, dmg || 1, f.ev);
    f.had = type => f.ev.some(e => e.type === type);
    /** เดินจน stop() เป็นจริงหรือครบ sec แล้วคืนทุกภาพที่เห็น (ทุก 3 สเต็ป) */
    f.watch = (key, sec, stop) => {
      const seen = [];
      for (let i = 0; i <= sec / DT && !(stop && stop()); i++) { if (i % 3 === 0) seen.push(look(key, k, f.time)); f.step(); }
      return seen;
    };
    f.next = count => { k.count = count; k.rest = 0; f.step(); return f; };
    return f;
  }
  window.__art = { look: look, byCode: byCode, start: start, paint: paint };
  const render = r.render;
  r.render = function (g, time) { window.__clock = time; render.call(this, g, time); }; // เวลาที่เกมใช้วาดเฟรมล่าสุด
}

/** ในหน้าเว็บ: พาบอสผ่านทุกสถานะด้วย stepKing/hitKing จริง คืนลำดับช่องที่ถูกวาดในแต่ละช่วง */
function kingTour(side) {
  const A = window.__art, KING = window.CQ.PumpkinKing.KING, out = {};
  const put = (name, seen) => {
    const runs = [];
    seen.forEach(s => { if (!runs.length || runs[runs.length - 1] !== s.cell) runs.push(s.cell); });
    out[name] = { runs: runs, min: Math.min(...seen.map(s => s.score)), extra: Math.max(...seen.map(s => s.extra)), feet: [Math.min(...seen.map(s => s.feet)), Math.max(...seen.map(s => s.feet))], fit: seen[0].fit, n: seen.length };
  };
  let f = A.start(side);
  put('sleep', [0, 0.3, 0.9, 1.7].map(t => A.look('king', f.k, t)));
  f.wake();
  put('idle', f.watch('king', 1.6));
  f.next(0);
  put('wind fire', f.watch('king', 1, () => f.had('fire')));
  put('fire', f.watch('king', KING.SPIT - 0.02));
  put('after fire', f.watch('king', 0.3).slice(3));
  f = A.start(side).wake().next(2);
  put('wind slam', f.watch('king', 1, () => f.k.act === 'air'));
  put('air', f.watch('king', 2, () => f.had('slam')));
  put('slam', f.watch('king', KING.LAND - 0.02));
  put('after slam', f.watch('king', 0.3).slice(3));
  f = A.start(side).wake().break();
  put('stun', f.watch('king', KING.STUN - 0.02));
  f.hit();
  const hit = f.watch('king', KING.WINCE - 0.01);
  put('hit', hit);
  out.hitClear = hit.filter(s => Math.abs(s.fit[0][0] - 1) < 0.03).length * 3 / 120; // วินาทีที่เห็นสีเต็ม (watch ดูทุก 3 สเต็ป)
  // บอสเรียกฟักทองเฉพาะตอนโกรธ: ผ่านครึ่งพลังด้วยการยิงจริง
  f.k.hp = KING.HALF + 1; f.hit(5);
  out.angered = f.k.angered;
  f.watch('king', 1);
  f.next(2);
  put('wind call', f.watch('king', 1, () => f.had('summon')));
  out.normalFit = out.idle.fit;
  f.break(); f.hit(99);
  out.down = f.k.dead;
  put('dead', f.watch('king', 1.15));
  f.watch('king', 0.5); // เปลือกจางหายจนหมด
  out.gone = A.look('king', f.k, f.time).ink;
  // ตายกลางอากาศ: ยังไม่ยุบจนกว่าจะถึงพื้น
  f = A.start(side).wake().next(2);
  f.watch('king', 1, () => f.k.act === 'air'); f.watch('king', 0.25);
  f.break(); Object.assign(f.k, { angered: true, hp: 1 }); f.hit();
  put('dead in air', f.watch('king', 1, () => f.k.act !== 'air'));
  return out;
}

/** ในหน้าเว็บ: จำนวนพิกเซลสีส้มทึบมากสุดที่โผล่นอกตัวบอสตอนเรียกฟักทอง ตลอดรอบโบกของเถา (เถาต้องมีแต่สีเขียวกับเส้นขอบ) */
function skinOutside(side) {
  const A = window.__art, k = A.start(side).wake().k, cell = window.__cells.king[4], worst = { n: 0 };
  Object.assign(k, { shield: null, act: 'windCall', actT: 0.3 });
  for (let i = 0; i < 90; i++) {
    const time = i / 90 * 2 * Math.PI / 14, d = A.paint('king', k, time), N = Math.sqrt(d.length / 4), pad = (N - 256) / 2;
    let n = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const j = (y * N + x) * 4, cx = x - pad, cy = y - pad, inside = cx >= 0 && cx < 256 && cy >= 0 && cy < 256;
      if (d[j + 3] <= 200 || (inside && cell[(cy * 256 + (k.face < 0 ? 255 - cx : cx)) * 4 + 3])) continue;
      if (d[j] > 150 && d[j + 1] < d[j] * 0.75) n++;
    }
    if (n > worst.n) Object.assign(worst, { n, time });
  }
  return worst;
}

/** ในหน้าเว็บ: ยิงโดนทุก every วินาทีตลอดช่วงโล่แตก คืนจำนวนภาพของแต่ละท่าในช่วงมึนและหลังมึน */
function openWindow(every) {
  const A = window.__art, KING = window.CQ.PumpkinKing.KING, f = A.start(-1).wake().break(), n = { stun: {}, later: {} };
  let shot = 0;
  for (let i = 0; f.k.shield === null; i++) {
    if (f.time >= shot) { f.k.hp = KING.HP; f.hit(); shot = f.time + every; }
    if (i % 4 === 0) { const c = A.look('king', f.k, f.time).cell, o = f.k.stunT > 0 ? n.stun : n.later; o[c] = (o[c] || 0) + 1; }
    f.step();
  }
  return n;
}

/** ในหน้าเว็บ: ทุกภาพของโล่สี color จากสถานะจริง */
function shieldTour(color) {
  const A = window.__art, KING = window.CQ.PumpkinKing.KING, lv = window.CQ.debug.game.lv, out = {};
  const f = A.start(-1);
  lv.sw = color === 'purple' ? 'orange' : 'purple';
  const put = (name, seen) => { out[name] = { cells: [...new Set(seen.map(s => s.cell))].sort(), min: Math.min(...seen.map(s => s.score)), extra: Math.max(...seen.map(s => s.extra)) }; };
  put('asleep', [A.look('kingShield', f.k, 0)]);
  f.wake();
  put('normal', f.watch('kingShield', 1.2));
  f.hit();
  out.blocked = f.had('block');
  put('hit', f.watch('kingShield', KING.BLOCK - 0.01));
  f.step(); f.step();
  put('after hit', f.watch('kingShield', 1.2));
  f.break();
  put('break', f.watch('kingShield', KING.BREAK - 0.02));
  f.step(); f.step(); f.step();
  put('open', f.watch('kingShield', 0.5));
  return out;
}

async function artFiles(browser, tag) {
  const { context, page } = await openArt(browser, {});
  for (const [key, o] of Object.entries(page.sheetInfo)) {
    const want = SHEETS[key];
    check(tag + key + ' sheet is ' + want.w + 'x' + want.h, o.w === want.w && o.h === want.h, o);
    check(tag + key + ' alpha is only 0 or 255', o.halfAlpha === 0, o.halfAlpha);
    check(tag + key + ' keeps 4 px clear around every cell', o.margin >= 4 && o.margin < 128, o.margin);
  }
  check(tag + 'every king cell stands on y = 240', page.sheetInfo.king.bottoms.every(b => b === 240), page.sheetInfo.king.bottoms);
  await context.close();
}

/** openFight + ชีตจากดิสก์ + ตัวช่วยเทียบช่อง */
async function openArt(browser, o) {
  const h = await openFight(browser, o);
  h.page.sheetInfo = await h.page.evaluate(readSheets, { king: dataUrl('king'), kingShield: dataUrl('kingShield') });
  await h.page.evaluate(artTools);
  if (!o.route) await settled(h.page);
  return h;
}

/** รอจนชีตบอสและโล่โหลดเสร็จหรือพัง */
const settled = page => loaded(page, keys => { const h = CQ.debug.renderer.hauntedImages || {}; return keys.every(k => h[k] === false || (h[k] && h[k].complete)); }, Object.keys(SHEETS));

// [คะแนนต่ำสุด, ของที่วาดเกินมากสุด] ภาพจากชีตล้วน ๆ ต้องตรงแทบทุกพิกเซล ท่าที่มีเอฟเฟกต์ทับ (Z, ประกาย, ดาว, เถา) ยอมให้ตามขนาดเอฟเฟกต์
const EXACT = [0.99, 0.002], EFFECTS = { sleep: [0.99, 0.03], 'wind fire': [0.85, 0.02], stun: [0.95, 0.05], 'wind call': [0.95, 0.2] };
/** ภาพทั้งช่วงตรงกับช่องในชีตที่ตำแหน่งยึดพอดี และไม่มีอะไรวาดเกิน */
const clean = (v, name) => { const [min, extra] = EFFECTS[name] || EXACT; return v.min >= min && v.extra <= extra; };

async function artCells(browser, tag) {
  const { context, page, errors } = await openArt(browser, {});
  const HARD = {
    sleep: [3], 'wind fire': [4, 5], fire: [6], 'wind slam': [7], air: [8], slam: [9], hit: [12], 'wind call': [4], dead: [13, 14, 15], 'dead in air': [13]
  };
  const LOOP = { idle: [0, 1, 2], 'after fire': [0, 1, 2], 'after slam': [0, 1, 2], stun: [10, 11] };
  const seen = new Set();
  for (const side of [-1, 1]) {
    const face = tag + 'facing ' + (side < 0 ? 'left' : 'right') + ': ';
    const t = await page.evaluate(kingTour, side);
    check(face + 'the tour really got angry and was defeated', t.angered && t.down, t);
    for (const [name, cells] of Object.entries(HARD)) {
      t[name].runs.forEach(c => seen.add(side + ':' + c));
      check(face + name + ' draws cell ' + cells.join(' → '), t[name].runs.join() === cells.join() && clean(t[name], name), t[name]);
    }
    for (const [name, cells] of Object.entries(LOOP)) {
      t[name].runs.forEach(c => seen.add(side + ':' + c));
      const all = name.startsWith('after') || cells.every(c => t[name].runs.includes(c));
      check(face + name + ' loops cells ' + cells.join(), all && t[name].runs.every(c => cells.includes(c)) && clean(t[name], name), t[name]);
    }
    // แถวทึบสุดท้ายของชีตคือ y = 240 จุดยึดอยู่ที่ขอบบนของแถวนั้น ภาพจึงจบที่ฐาน + ครึ่งหน่วย
    const feet = Object.entries(t).filter(([, v]) => v && v.feet);
    const off = feet.filter(([, v]) => v.feet[0] !== 0.5 || v.feet[1] !== 0.5).map(([n, v]) => n + ' ' + v.feet);
    check(face + 'feet are drawn at k.y + k.h in every pose', feet.length >= 14 && off.length === 0, off);
    check(face + 'the wince is seen in full colour for about 0.1 s', t.hitClear >= 0.09, t.hitClear);
    const skin = await page.evaluate(skinOutside, side);
    check(face + 'the calling vines carry no pumpkin skin with them', skin.n === 0, skin);
    check(face + 'nothing is left after the death animation', t.gone === 0, t.gone);
    check(face + 'calm colours come straight from the sheet', t.normalFit.every(f => Math.abs(f[0] - 1) < 0.03 && Math.abs(f[1]) < 4), t.normalFit);
    const tint = t['wind call'].fit.map(f => f[0] * 128 + f[1]); // สีเทากลางในชีตกลายเป็นสีอะไรตอนโกรธ
    check(face + 'anger tints the sprite red', tint[0] - tint[1] >= 30 && tint[0] - tint[2] >= 30, tint);
  }
  check(tag + 'all 16 king cells were seen in both directions', seen.size === 32, [...seen]);

  // วาดกลับด้านรอบกึ่งกลางตัวพอดี
  const mirror = await page.evaluate(() => {
    const A = window.__art, k = A.start(-1).wake().k, d = [1, -1].map(face => { k.face = face; return Array.from(A.paint('king', k, 0)); }), N = Math.sqrt(d[0].length / 4);
    let bad = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4, j = (y * N + N - 1 - x) * 4;
      if (d[0][i + 3] <= 200 && d[1][j + 3] <= 200) continue; // เงาโปร่งบนพื้นไม่นับ
      if ([0, 1, 2, 3].some(q => Math.abs(d[0][i + q] - d[1][j + q]) > 2)) bad++;
    }
    return bad;
  });
  check(tag + 'left and right are mirror images around the middle of the body', mirror === 0, mirror);

  for (const every of [0.3, 0.2]) {
    const n = await page.evaluate(openWindow, every);
    const share = o => (o[12] || 0) / Object.values(o).reduce((a, b) => a + b, 0);
    check(tag + 'shot every ' + every + ' s: the wince shows but stays a minority', n.stun[12] > 0 && n.later[12] > 0 && share(n.stun) <= 0.3 && share(n.later) <= 0.3 && n.stun[10] > 0 && n.stun[11] > 0, { n, stun: share(n.stun), later: share(n.later) });
  }

  const cells = new Set();
  for (const [color, row] of [['purple', 0], ['orange', 4]]) {
    const t = await page.evaluate(shieldTour, color), name = tag + color + ' shield: ';
    const is = (k, want) => t[k].cells.join() === want.map(c => c + row).join() && clean(t[k]);
    Object.values(t).forEach(v => v.cells && v.cells.forEach(c => c !== null && cells.add(c)));
    check(name + 'normal alternates two cells', is('normal', [0, 1]) && is('after hit', [0, 1]), t);
    check(name + 'a blocked shot shows the hit cell', t.blocked && is('hit', [2]), t);
    check(name + 'breaking shows the broken cell in its own colour, then nothing', is('break', [3]) && t.open.cells.join() === '' && t.asleep.cells.join() === '', t);
  }
  check(tag + 'all 8 shield cells were seen', cells.size === 8, [...cells]);
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

/** ภาพที่ใช้กับบอสในเกมตอนนี้: 'sheet' | 'code' (ภาพสำรองครบทุกพิกเซล) | 'broken' (ไม่ใช่ทั้งสองอย่าง) | null (ไม่ได้วาด) */
const drawnWith = (page, key) => page.evaluate(key => {
  const A = window.__art, k = CQ.debug.game.boss, l = A.look(key, k, window.__clock);
  return !l.ink ? null : l.score >= 0.85 ? 'sheet' : A.byCode(key, k, window.__clock) ? 'code' : 'broken';
}, key);

/** สู้จนชนะโดยเกมใช้ภาพตาม want = { king, kingShield } ('sheet' | 'code') */
async function fightLooks(page, name, want) {
  await wakeKing(page);
  const looks = async () => ({ king: await drawnWith(page, 'king'), kingShield: await drawnWith(page, 'kingShield') });
  let got = await looks();
  check(name + 'king is drawn from ' + want.king + ', shield from ' + want.kingShield, JSON.stringify(got) === JSON.stringify(want), got);
  await setBoss(page, { rest: 0 });
  need('พ่นไฟ', await until(page, g => { g.player.invuln = 1e9; return g.fires.length > 0; }, 120));
  await page.evaluate(() => { const g = CQ.debug.game; CQ.Switches.setState(g.lv, g.boss.shield, [g.player]); });
  await step(page, 2);
  got = await looks();
  check(name + 'king is stunned, still from ' + want.king, (await read(page)).boss.stunT > 0 && got.king === want.king, got);
  await setBoss(page, { angered: true, hp: 1, openT: FAR, rest: FAR });
  need('บอสแพ้', await hold(page, ['ArrowRight', 'KeyX'], g => g.boss.dead, 400));
  need('เหรียญออก', await until(page, g => g.boss.dropped, 120));
  await step(page, 60);
  check(name + 'the fight can be won and drops 5 coins', (await read(page)).coins === 5);
}

async function artBlocked(browser, tag, blocked) {
  const { context, page, errors } = await openArt(browser, { blocked });
  const kind = k => blocked.includes(k) ? 'code' : 'sheet';
  await fightLooks(page, tag, { king: kind('king'), kingShield: kind('kingShield') });
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

/** ไฟล์ค้างอยู่ แล้วมาถึง (ok) หรือพัง กลางไฟต์ */
async function artLate(browser, tag, ok) {
  const held = [];
  const keys = Object.keys(SHEETS);
  const { context, page, errors } = await openArt(browser, {
    blocked: ok ? [] : keys, route: async c => { for (const k of keys) await c.route('**/' + SHEETS[k].file, r => { held.push(r); }); }
  });
  await wakeCalm(page);
  const looks = async () => [await drawnWith(page, 'king'), await drawnWith(page, 'kingShield')].join();
  const before = await looks();
  check(tag + 'code drawing is used while the files are on their way', held.length === 2 && before === 'code,code', { held: held.length, before });
  for (const r of held) await (ok ? r.continue() : r.abort());
  await settled(page);
  await step(page, 2);
  const want = ok ? 'sheet' : 'code', after = await looks();
  check(tag + 'the same fight goes on, drawn from ' + want, after === want + ',' + want, after);
  await page.evaluate(() => { const g = CQ.debug.game; g.boss = CQ.PumpkinKing.makeKing(g.lv); });
  await fightLooks(page, tag, { king: want, kingShield: want });
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

/** ไฟล์มาถึงแค่บางส่วน: เบราว์เซอร์รู้ขนาดภาพแล้วแต่ยังวาดไม่ได้ ต้องใช้ภาพสำรองไปจนไฟล์ครบ */
async function artHalf(browser, tag) {
  const keys = Object.keys(SHEETS);
  const { context, page, errors } = await openArt(browser, {
    route: async c => { for (const k of keys) await c.route('**/' + SHEETS[k].file, r => r.continue({ url: r.request().url() + '?half' })); }
  });
  await loaded(page, keys => keys.every(k => { const i = CQ.debug.renderer.hauntedImages[k]; return i && i.naturalWidth > 0 && !i.complete; }), keys);
  await wakeCalm(page);
  const shield = (await read(page)).boss.shield, calm = { shield: null, openT: FAR, angered: false, flash: 0 };
  // [ชื่อ, สถานะ, ชิ้นที่ต้องเห็น]
  const states = [
    ['open', calm, ['king']],
    ['shielded', { ...calm, shield }, keys],
    ['angry', { ...calm, shield, angered: true }, keys],
    ['hit', { ...calm, flash: 0.1 }, ['king']]
  ];
  for (const want of ['code', 'sheet']) {
    for (const [name, patch, parts] of states) {
      await setBoss(page, patch);
      await step(page, 1);
      const got = {};
      for (const k of parts) got[k] = await drawnWith(page, k);
      check(tag + (want === 'code' ? '40% of each file' : 'whole files') + ', ' + name + ': drawn from ' + want, parts.every(k => got[k] === want), got);
    }
    if (want === 'code') { halves.forEach(finish => finish()); await settled(page); }
  }
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

/** เปิดจากไฟล์ตรง ๆ: canvas ถูกห้ามอ่านพิกเซล การย้อมสีต้องไม่พึ่งการอ่าน */
async function artFile(browser, tag) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await context.addInitScript(freezeClock);
  const page = await context.newPage(), errors = watchErrors(page, []);
  await page.goto('file://' + root + '/index.html');
  await page.locator('.stage-haunted').click();
  await step(page, 2);
  await page.locator('#btn-normal').click();
  await step(page, 10);
  await settled(page);
  for (const patch of [{}, { angered: true, hp: 20 }, { flash: 0.1 }, { shield: 'purple' }]) await page.evaluate(pose, { boss: Object.assign({}, OPEN, patch) });
  check(tag + 'sheets load and every tint draws over file://', await page.evaluate(() => ['king', 'kingShield'].every(k => CQ.debug.renderer.hauntedImage(k))) && errors.length === 0, errors);
  await context.close();
}

/** ผู้เล่นพลาด = บอสหยุดเดินทั้งตัว ภาพชั่วขณะ (กะพริบขาว สะดุ้ง โล่แตก) ต้องจบเอง ไม่ค้างตลอดท่าพลาด */
async function artFreeze(browser, tag) {
  const { context, page, errors } = await openArt(browser, {});
  await wakeCalm(page);
  const at = () => page.evaluate(() => { const g = CQ.debug.game, t = window.__clock; return { t: g.boss.t, king: window.__art.look('king', g.boss, t), shield: window.__art.look('kingShield', g.boss, t).cell, dying: g.deathAnim !== null }; });
  await page.evaluate(() => {
    const g = CQ.debug.game, p = g.player, k = g.boss;
    CQ.Switches.setState(g.lv, k.shield, [p]);
    p.hp = 1; p.invuln = 0;
    window.__step(1);
    CQ.PumpkinKing.hitKing(k, g.lv, 1, []);
    g.fires.push({ x: p.x + p.w / 2, y: p.y + 14, vx: 0, vy: 0, r: 8, kind: 'ghost', t: 0, life: 5 });
    window.__step(1);
  });
  const a = await at();
  await step(page, 30);
  const b = await at();
  check(tag + 'player dies in the frame of a hit on a freshly broken shield', a.dying && b.dying && a.t === b.t && a.king.cell === 12 && a.shield >= 3 && a.shield % 4 === 3, { a, b });
  check(tag + 'the wince, white flash and broken shield end while the player falls', [10, 11].includes(b.king.cell) && Math.abs(b.king.fit[0][0] - 1) < 0.03 && b.shield === null, b);
  need('เกิดใหม่', await until(page, g => g.deathAnim === null, 120));
  const c = await at();
  check(tag + 'after the restart the king sleeps with nothing left over', c.king.cell === 3 && c.king.score >= 0.99 && c.shield === null, c);
  check(tag + 'no console/page errors', errors.length === 0, errors);
  await context.close();
}

async function art(browser) {
  await runScenes(browser, [
    ['files', artFiles], ['cells', artCells], ['no king file', artBlocked, ['king']], ['no shield file', artBlocked, ['kingShield']],
    ['late', artLate, true], ['late failure', artLate, false], ['half', artHalf], ['freeze', artFreeze], ['file://', artFile]
  ]);
}

/** แต่ละฉากมี page ของตัวเองและรันพร้อมกัน ฉากที่ล้มกลางทาง = FAIL */
async function runScenes(browser, scenes) {
  await Promise.all(scenes.map(([name, run, arg]) => run(browser, '[' + name + '] ', arg).then(
    () => check('[' + name + '] scene finished', true),
    e => check('[' + name + '] scene finished', false, String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')))));
}

const PHASES = { visual: visual, art: art, fight: fight, music: music };

(async () => {
  if (!PHASES[phase]) {
    console.error('unknown phase "' + phase + '" (available: ' + Object.keys(PHASES).join(', ') + ')');
    process.exit(2);
  }
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const server = await serve();
  const browser = await chromium.launch();
  try {
    await PHASES[phase](browser);
  } finally {
    await browser.close();
    server.close();
  }
  console.log((failed ? 'FAILED ' : 'PASSED ') + passed + ' ok, ' + failed + ' fail');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
