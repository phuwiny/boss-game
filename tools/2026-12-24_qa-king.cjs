/* QA บอสราชาฟักทอง (สเตจ 4) ในเบราว์เซอร์จริง (Playwright Chromium)
 *   node tools/2026-12-24_qa-king.cjs [phase]      phase: visual (ค่าเริ่มต้น)
 *   visual: วาง state บอส/โล่/คลื่นเอง แล้วตรวจภาพที่ 1366×768, 390×844, 844×390
 *   QA_PORT (ค่าเริ่มต้น 8021) / QA_OUT=<โฟลเดอร์ screenshot> / QA_DPR (ค่าเริ่มต้น 1)
 * นาฬิกาของหน้าเว็บอยู่ในมือสคริปต์: หลังวาง state แล้วไม่เดินเกมอีก ภาพจึงไม่โดน main.js แก้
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

let failed = 0, passed = 0;
function check(name, ok, info) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'ok    ' : 'FAIL  ') + name + (ok || info === undefined ? '' : '  → ' + JSON.stringify(info)));
}

function serve() {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404).end(); return; }
      res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
      res.end(data);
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
 * spec = { boss: ฟิลด์ที่ทับ makeKing หรือ null, lift: ลอยเหนือพื้น (px), waves: [{dx, dir}] dx จากกึ่งกลางบอส,
 *          sw: สีบล็อกที่ทึบ, focus: เลื่อนกึ่งกลางกล้องจากกึ่งกลางบอส (px) }
 */
function pose(spec) {
  const CQ = window.CQ, g = CQ.debug.game, r = CQ.debug.renderer, T = CQ.PHYS.T;
  const k = CQ.PumpkinKing.makeKing(g.lv);
  const home = { x: k.x + k.w / 2, floor: k.y + k.h };
  if (spec.boss) {
    Object.assign(k, { state: 'fight' }, spec.boss);
    k.y = k.floorY - (spec.lift || 0);
    g.boss = k;
  } else g.boss = null;
  g.waves = (spec.waves || []).map(w => ({ x: home.x + w.dx, y: home.floor, dir: w.dir, dist: 40, t: 0.2 }));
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

/** ท่าที่ต้องดูต่างกัน (โล่ปิดไว้ทุกท่า เทียบเฉพาะตัวบอส) */
const OPEN = { shield: null, openT: 3 };
const POSES = {
  sleep: { boss: { state: 'sleep' } },
  idle: { boss: OPEN },
  warn: { boss: Object.assign({ act: 'windFire', actT: 0.2 }, OPEN) },
  call: { boss: Object.assign({ act: 'windCall', actT: 0.2, hp: 20, angered: true }, OPEN) },
  spit: { boss: Object.assign({ act: 'idle', spitT: 0.2 }, OPEN) },
  crouch: { boss: Object.assign({ act: 'windSlam', actT: 0.2 }, OPEN) },
  air: { boss: Object.assign({ act: 'air', vy: -200 }, OPEN), lift: 60 },
  stun: { boss: Object.assign({ stunT: 1 }, OPEN) },
  hit: { boss: Object.assign({ flash: 0.1 }, OPEN) },
  angry: { boss: Object.assign({ hp: 20, angered: true }, OPEN) },
  dead: { boss: Object.assign({ dead: true, deadT: 0.6, hp: 0 }, OPEN) }
};

async function openGame(browser, size) {
  const context = await browser.newContext({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: DPR, hasTouch: size.touch, isMobile: size.touch });
  await context.addInitScript(freezeClock);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text() + ' ' + (m.location().url || '')); });
  await page.goto('http://127.0.0.1:' + PORT + '/?seed=qa-king', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.stage-haunted').click();
  await page.evaluate(() => window.__step(2));
  await page.locator('#btn-normal').click();
  await page.waitForFunction(() => CQ.debug.state === 'playing');
  await page.evaluate(() => window.__step(30));
  await page.waitForFunction(() => Object.values(CQ.debug.renderer.hauntedImages || {}).every(i => !i || i.complete) && CQ.debug.renderer.itemAtlas.complete);
  await page.evaluate(() => window.__step(2));
  await page.addStyleTag({ content: '#toast { display: none !important; }' });
  return { context, page, errors };
}

/**
 * รูปทรงของโล่โดยไม่พึ่งสี (ต้องมี g.boss ที่มีโล่):
 * outline = พิกเซลทึบของโล่ที่วาดเดี่ยว ๆ (เส้นวง + ตรา), mark = ลายในตรา (ต่างจากสีพื้นของตราเอง)
 */
function shieldPattern(color) {
  const r = window.CQ.debug.renderer, k = window.CQ.debug.game.boss, main = r.ctx;
  k.shield = color;
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.ceil(150 * r.S);
  r.ctx = cv.getContext('2d');
  const cx = r.cx, cy = r.cy;
  r.cx = k.x + k.w / 2 - 75; r.cy = k.y + k.h - 56 - 75;
  r.ctx.setTransform(r.S, 0, 0, r.S, -r.cx * r.S, -r.cy * r.S);
  r.drawKingShield(k, 10);
  const d = r.ctx.getImageData(0, 0, cv.width, cv.height).data, outline = [];
  r.ctx = main; r.cx = cx; r.cy = cy;
  for (let i = 3; i < d.length; i += 4) outline.push(d[i] > 180);
  const sp = r.sprites['kshield_' + color], n = sp.width;
  const x0 = Math.round(n * 0.2), side = n - 2 * x0; // เฉพาะกลางตรา ไม่เอาขอบ
  const px = sp.getContext('2d').getImageData(x0, x0, side, side).data, count = {};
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

async function visualAt(browser, size) {
  const tag = size.w + 'x' + size.h;
  const { context, page, errors } = await openGame(browser, size);
  try {
    const shot = name => page.screenshot({ path: path.join(SHOTS, tag + '_' + name + '.png') });
    const posed = spec => page.evaluate(pose, spec);

    // render ต้องทนได้เมื่อ g.waves ยังไม่มี (main.js ก่อน Task 4)
    check(tag + ' render without g.waves', await page.evaluate(() => {
      const g = CQ.debug.game;
      delete g.waves;
      CQ.debug.renderer.render(g, 1);
      return true;
    }).catch(() => false));
    check(tag + ' no castle throne in the king room', await page.evaluate(() => !CQ.debug.renderer.decor.some(d => d.k === 'throne')));
    check(tag + ' renderer has drawKing / drawKingShield / drawWave', await page.evaluate(() => ['drawKing', 'drawKingShield', 'drawWave'].every(n => typeof CQ.debug.renderer[n] === 'function')));

    // ── ท่าต่าง ๆ: เทียบกรอบรอบตัวบอส (พิกัดตามตัว จึงไม่นับแค่ตำแหน่งที่ขยับ) ──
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
    const pp = await page.evaluate(shieldPattern, 'purple'), po = await page.evaluate(shieldPattern, 'orange');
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
    // จุดตรวจ: กึ่งกลาง และขอบวงสว่างเต็มด้านซ้าย/บน เทียบกับภาพเดียวกันที่ไม่มีบอส/คลื่น
    for (const [name, spec, pts] of [
      ['king (3.8T)', { boss: OPEN }, [[0, -42], [-60, -42], [0, -102]]],
      ['wave (1.5T)', { waves: [{ dx: -60, dir: -1 }] }, [[-60, -11], [-80, -11], [-60, -31]]]
    ]) {
      const alpha = [];
      for (const sp of [spec, { boss: null }]) {
        const a = await posed(Object.assign({ focus: -60 }, sp));
        alpha.push(await page.evaluate(([x, floor, pts]) => {
          const r = CQ.debug.renderer, k = 0.5; // DARK_RES ของ js/render-haunted.js
          const c = r.darkCv.getContext('2d'), ox = Math.floor(r.cx * k) / k, oy = Math.floor(r.cy * k) / k;
          return pts.map(p => c.getImageData(Math.floor((x + p[0] - ox) * k), Math.floor((floor + p[1] - oy) * k), 1, 1).data[3]);
        }, [a.home.x, a.home.floor, pts]));
      }
      const mean = v => v.reduce((s, n) => s + n, 0) / v.length;
      check(tag + ' darkness is cut around the ' + name, alpha[0].every(v => v <= 60) && mean(alpha[1]) - mean(alpha[0]) >= 50, { lit: alpha[0], unlit: alpha[1] });
    }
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

async function visual(browser) {
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const size of SIZES) await visualAt(browser, size);
  console.log('screenshots: ' + SHOTS);
}

const PHASES = { visual: visual };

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
