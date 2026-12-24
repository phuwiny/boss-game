/* ส่งออกเพลงสังเคราะห์เป็น WAV 16-bit ให้คนฟังก่อนใส่ในเกม (Playwright Chromium)
 *   QA_OUT=<โฟลเดอร์> node tools/2026-12-24_render-songs.cjs      เพลงละ 2 รอบ
 * ใช้ CQ.Audio.renderSong ซึ่งเป็นตัวสร้างเสียงเดียวกับในเกม
 * ความดังในไฟล์คือก่อนคูณระดับเพลงของเกม (ในเกมเบากว่านี้) แต่สัดส่วนระหว่างเพลงเท่ากับในเกม
 * จบด้วย exit code 1 ถ้าไฟล์เงียบ, peak เกิน 0.98 หรือรอยต่อของรอบเงียบเกินหนึ่ง step (เพลงเมนูดู SEAM_STEPS)
 * Tooling only: no runtime dependency for the game. อย่า commit ไฟล์ WAV
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const OUT = process.env.QA_OUT || path.join(os.tmpdir(), 'cq-songs');
const LOOPS = 2;
const FILES = { menu: 'menu.wav', hauntedExplore: 'stage4-explore.wav', hauntedBoss: 'stage4-boss.wav' };
const SILENT = 0.001; // −60 dBFS
// รอยต่อเงียบได้ไม่เกินกี่ step เพลงเมนูเดิมจบด้วยตัวหยุดซึ่งเงียบ 1.01 step และห้ามแก้โน้ต จึงผ่อนให้ 1.05
const SEAM_STEPS = { menu: 1.05, hauntedExplore: 1, hauntedBoss: 1 };

/** Float32 mono → WAV 16-bit */
function wav(samples, rate) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  return b;
}

const rms = (s, a, b) => { let e = 0; for (let i = a; i < b; i++) e += s[i] * s[i]; return Math.sqrt(e / (b - a)); };

/** ช่วงเงียบที่ยาวที่สุด (วินาที) ในช่วง [from, to): RMS ของหน้าต่าง 5 ms ต่ำกว่า SILENT โดยเลื่อนหน้าต่างทีละ sample */
function longestSilence(s, rate, from, to) {
  const w = Math.round(rate * 0.005), end = Math.min(s.length, Math.round(to * rate));
  let i = Math.round(from * rate), e = 0, run = 0, worst = 0;
  for (let n = i; n < end; n++) {
    e += s[n] * s[n];
    if (n - i >= w) { e -= s[i] * s[i]; i++; }
    if (n - i < w - 1) continue;
    run = e / w < SILENT * SILENT ? run + 1 : 0;
    if (run) worst = Math.max(worst, run + w - 1);
  }
  return worst / rate;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  let failed = 0;
  try {
    const page = await browser.newPage();
    for (const f of ['songs.js', 'audio.js']) await page.addScriptTag({ path: path.join(root, 'js', f) });
    for (const id of Object.keys(FILES)) {
      const r = await page.evaluate(async ([id, loops]) => {
        const buf = await CQ.Audio.renderSong(id, loops);
        const bytes = new Uint8Array(buf.getChannelData(0).buffer);
        let bin = '';
        for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
        const song = CQ.SONGS[id];
        return { rate: buf.sampleRate, step: 60 / song.bpm / 2, steps: song.steps, data: btoa(bin) };
      }, [id, LOOPS]);
      const raw = Buffer.from(r.data, 'base64');
      const s = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
      const file = path.join(OUT, FILES[id]);
      fs.writeFileSync(file, wav(s, r.rate));

      const loop = r.step * r.steps;
      const peak = s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      const level = rms(s, 0, Math.round(loop * LOOPS * r.rate));
      const seam = longestSilence(s, r.rate, loop - 4 * r.step, loop + 4 * r.step);
      const limit = SEAM_STEPS[id] * r.step;
      const bad = [];
      if (level < SILENT) bad.push('ไฟล์เงียบ');
      if (peak > 0.98) bad.push('peak เกิน 0.98');
      if (seam > limit) bad.push('รอยต่อเงียบเกิน ' + SEAM_STEPS[id] + ' step');
      if (bad.length) failed++;
      console.log((bad.length ? 'FAIL  ' : 'ok    ') + file + ' · ' + (s.length / r.rate).toFixed(1) + ' s · peak ' + peak.toFixed(3) +
        ' · RMS ' + level.toFixed(4) + ' · รอยต่อเงียบ ' + seam.toFixed(4) + '/' + limit.toFixed(4) + ' s' + (bad.length ? ' → ' + bad.join(', ') : ''));
    }
  } finally { await browser.close(); }
  if (failed) process.exitCode = 1;
})().catch(e => { console.error(e); process.exitCode = 1; });
