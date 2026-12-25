/* QA เหรียญลับสเตจ 1 ในเบราว์เซอร์จริง (Playwright Chromium)
 *   node tools/2026-12-25_qa-secret.cjs        QA_OUT=<โฟลเดอร์ screenshot>
 * วางผู้เล่นไว้ใกล้จุดทดสอบผ่าน CQ.debug.game แล้วเดิน/กระโดดด้วยคีย์บอร์ดจริง
 * มีข้อไหน FAIL จะจบด้วย exit code 1
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const OUT = process.env.QA_OUT || path.join(require('node:os').tmpdir(), 'cq-secret');
const F = 196, H = 272; // คอลัมน์แรกของช่วง 6 และ 8
const VIEWS = [
  { name: '1366x768', width: 1366, height: 768 },
  { name: '844x390', width: 844, height: 390, touch: true },
  { name: '390x844', width: 390, height: 844, touch: true },
  { name: '640x360', width: 640, height: 360, touch: true }
];

let failed = 0;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const server = require('node:http').createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const file = path.resolve(root, '.' + (p === '/' ? '/index.html' : p));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(err ? '' : data);
  });
});

/** วางผู้เล่นยืนที่คอลัมน์ tx บนขอบบนของแถว floor */
const place = (page, tx, floor) => page.evaluate(([x, y]) => {
  const g = CQ.debug.game, p = g.player;
  p.x = x * 32 + 6; p.y = y * 32 - p.h; p.vx = p.vy = 0; p.onGround = true; p.face = 1;
  g.enemies.length = 0;
  CQ.debug.renderer.updateCamera({ x: p.x, y: p.y }, 1, 0, true);
}, [tx, floor]);
const info = page => page.evaluate(() => {
  const g = CQ.debug.game, p = g.player, s = g.secrets;
  return { state: CQ.debug.state, tx: p.x / 32, feet: (p.y + p.h) / 32, ground: p.onGround, goal: g.goal, collected: g.collected, deaths: g.deaths,
    toast: document.getElementById('toast').textContent, s: s && { n: s.collected, total: s.total, sky: s.skyVis, found: s.skyFound, vis: s.coins.map(c => c.vis) } };
});

async function run(browser, view, port) {
  const check = (name, ok, detail) => {
    if (!ok) failed++;
    console.log((ok ? 'ok    ' : 'FAIL  ') + view.name + ' ' + name + (ok ? '' : ' — ' + JSON.stringify(detail)));
  };
  const ctx = await browser.newContext({ viewport: { width: view.width, height: view.height }, hasTouch: !!view.touch, isMobile: !!view.touch, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const shot = n => page.screenshot({ path: path.join(OUT, view.name + '-' + n + '.png') });
  const start = async () => { await page.click('#btn-normal'); await page.waitForFunction(() => CQ.debug.state === 'playing'); await page.waitForTimeout(300); };
  await page.goto('http://127.0.0.1:' + port + '/?seed=qa-secret');
  await page.waitForTimeout(600);
  await start();
  let i = await info(page);
  check('เริ่มเกม 0/10 และเป้าหมายยังเป็น 40', i.s.n === 0 && i.s.total === 10 && i.goal === 40, i);
  await shot('1-start');

  await place(page, F + 14, 14);
  await page.waitForTimeout(700);
  i = await info(page);
  check('อยู่บนพื้น เมฆยังซ่อน', i.s.sky === 0, i);
  await shot('2-tower-ground');

  await place(page, F + 11, 2);
  await page.waitForTimeout(2200); // รอเมฆปรากฏเต็มและข้อความเริ่มเกมหาย
  i = await info(page);
  check('ยืนบนยอดหอคอย เมฆปรากฏ', i.s.sky === 1, i);
  await shot('3-tower-top');

  // กระโดดจากขอบแผ่นไม้ไปเมฆก้อนแรกด้วยคีย์บอร์ดจริง แล้วปล่อยปุ่มเมื่ออยู่เหนือเมฆ
  await place(page, F + 9, 2);
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(x => CQ.debug.game.player.x / 32 > x, F + 12.4, { polling: 'raf', timeout: 5000 });
  await page.keyboard.down('Space');
  await page.waitForFunction(x => CQ.debug.game.player.x / 32 > x, F + 17, { polling: 'raf', timeout: 5000 });
  await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(900);
  await page.keyboard.up('Space');
  i = await info(page);
  check('กระโดดจากหอคอยลงเมฆก้อนแรกได้', i.ground && Math.abs(i.feet - 3) < 0.05, i);

  await place(page, F + 39, 2);
  await page.waitForTimeout(300);
  await shot('4-last-cloud');
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(60);
  await page.keyboard.up('ArrowRight');
  for (const tx of [40, 42, 44, 26, 33]) { await place(page, F + tx, 2); await page.waitForTimeout(120); }
  i = await info(page);
  check('เก็บบนฟ้าครบ 5 เหรียญทองไม่เพิ่ม', i.s.n === 5 && i.toast === 'เหรียญลับบนฟ้าครบ 5/5!', i);

  await place(page, H + 5, 14);
  await page.waitForTimeout(700);
  i = await info(page);
  check('ห่างหลุม เหรียญล่องหน', i.s.vis.every(v => v === 0), i);
  await shot('5-pit-far');
  await place(page, H + 14, 16);
  await page.waitForTimeout(700);
  i = await info(page);
  check('ลงหลุมแล้วเหรียญใกล้ตัวปรากฏ', i.s.n === 5 && i.s.vis.some(v => v === 1), i);
  await shot('6-pit-near');
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => CQ.debug.game.secrets.collected > 5, null, { timeout: 3000 }).catch(() => {});
  await page.keyboard.up('ArrowRight');
  i = await info(page);
  check('เดินไปแตะเหรียญล่องหนแล้วเก็บได้', i.s.n === 6, i);

  await page.evaluate(() => { const p = CQ.debug.game.player; p.y = 700; p.guard = 0; });
  await page.waitForFunction(() => CQ.debug.game.deaths === 1 && !CQ.debug.game.deathAnim, null, { timeout: 5000 });
  i = await info(page);
  check('พลาดแล้วเหรียญลับยังอยู่', i.s.n === 6, i);

  // เหรียญทองเหรียญสุดท้ายซ้อนกับเหรียญลับ: ต้องนับเหรียญลับก่อนจบด่าน
  await page.evaluate(h => {
    const g = CQ.debug.game;
    g.coins.forEach(c => { c.taken = true; });
    g.collected = g.goal - 1;
    const c = g.coins[0]; c.taken = false; c.x = (h + 12) * 32 + 16; c.y = 15 * 32 + 16;
  }, H);
  await place(page, H + 12, 16);
  await page.waitForFunction(() => CQ.debug.state === 'won', null, { timeout: 8000 });
  await page.waitForTimeout(400);
  i = await info(page);
  const win = await page.evaluate(() => {
    const e = document.getElementById('win-secret'), r = e.getBoundingClientRect(), b = document.getElementById('btn-win-home').getBoundingClientRect();
    return { text: e.textContent, hidden: e.hidden, ok: r.top >= 0 && b.bottom <= innerHeight, b: b.bottom };
  });
  check('เก็บพร้อมเหรียญสุดท้ายได้นับ และหน้าสรุปแสดง 7/10', i.s.n === 7 && win.text === 'เหรียญลับ 7/10' && !win.hidden, { i, win });
  check('หน้าสรุปไม่ล้นจอ', win.ok, win);
  await shot('7-result');

  await page.waitForTimeout(700);
  await page.click('#btn-again');
  await page.waitForFunction(() => CQ.debug.state === 'playing');
  i = await info(page);
  check('เล่นอีกครั้งเริ่มที่ 0', i.s.n === 0 && !i.s.found, i);

  // สเตจอื่นไม่มีเหรียญลับ
  await page.evaluate(() => localStorage.setItem('coinquest.stage', 'forest'));
  await page.reload();
  await page.waitForTimeout(500);
  await start();
  i = await info(page);
  check('สเตจ 2 ไม่มีตัวนับเหรียญลับ', i.s === null, i);
  await shot('8-forest');
  check('ไม่มี error ในเบราว์เซอร์', errors.length === 0, errors);
  await ctx.close();
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch();
  try {
    await Promise.all(VIEWS.map(v => run(browser, v, server.address().port).catch(e => { failed++; console.log('FAIL  ' + v.name + ' ' + e.message.split('\n')[0]); })));
  } finally { await browser.close(); server.close(); }
  console.log(failed ? failed + ' FAIL' : 'ผ่านทั้งหมด · screenshot: ' + OUT);
  process.exitCode = failed ? 1 : 0;
})();
