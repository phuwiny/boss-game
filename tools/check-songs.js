#!/usr/bin/env node
/*
 * ตรวจโน้ตเพลงใน js/songs.js และตัวเล่นเพลงใน js/audio.js
 *   node tools/check-songs.js
 * ตรวจได้แค่ทฤษฎีดนตรีกับข้อมูล ความไพเราะต้องให้คนฟังจาก tools/2026-12-24_render-songs.cjs
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');

// ── AudioContext จำลอง: จดโน้ตทุกตัวที่ตัวเล่นเพลงสั่ง และเดินเวลาเองได้ ──
let now = 0, log = [], timers = [];
function param(init) {
  const p = { value: init, set: [], ramp: [] };
  p.setValueAtTime = function (v, t) { p.set.push([v, t]); };
  p.exponentialRampToValueAtTime = function (v, t) { p.ramp.push([v, t]); };
  return p;
}
function FakeAC() {
  const ac = this;
  ac.state = 'running'; ac.sampleRate = 8000; ac.destination = {};
  Object.defineProperty(ac, 'currentTime', { get: function () { return now; } });
  ac.createGain = function () { return { context: ac, gain: param(1), connect: function (d) { this.out = d; } }; };
  ac.createBuffer = function (c, n) { return { getChannelData: function () { return new Float32Array(n); } }; };
  ac.createOscillator = function () {
    const o = { frequency: param(0), connect: function (d) { o.out = d; } };
    o.start = function (t) { o.t = t; };
    o.stop = function () {
      const r = o.out.gain.ramp;
      log.push({ t: o.t, type: o.type, freq: o.frequency.set[0][0], vol: r[0][0], dur: r[1][1] - o.t });
    };
    return o;
  };
}
const sandbox = {
  console: console,
  AudioContext: FakeAC,
  setInterval: function (fn) { timers.push(fn); return timers.length; },
  clearInterval: function (id) { timers[id - 1] = null; }
};
sandbox.window = sandbox;
vm.createContext(sandbox);
['js/songs.js', 'js/audio.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
});
const CQ = sandbox.CQ, SONGS = CQ.SONGS, Sound = CQ.Audio;
/** เดินเวลาไป sec วินาที ทีละ 50 ms แล้วคืนโน้ตที่ถูกสั่งในช่วงนั้น */
function run(sec) {
  log = [];
  for (let i = Math.round(sec / 0.05); i > 0; i--) { now += 0.05; timers.forEach(function (fn) { if (fn) fn(); }); }
  return log;
}

let n = 0;
function t(name, fn) { const info = fn(); n++; console.log('ok  ' + name + (info ? ' · ' + info : '')); }
function near(a, b, msg) { assert.ok(Math.abs(a - b) < 1e-9, msg + ': ' + a + ' ≠ ' + b); }
const freq = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };

// ── เพลงเมนู: ค่าคาดหวังคัดลอกจาก js/audio.js ที่ commit 9fe65bb ห้ามคำนวณจาก js/songs.js ──
const _ = 0;
const OLD_BPM = 132;
const OLD_MELODY = [
  72, 76, 79, 76, 84, _, 79, _,
  69, 72, 77, 72, 81, _, 77, _,
  67, 71, 74, 71, 79, _, 74, _,
  72, 76, 79, 84, 88, _, _, _,
  72, 76, 79, 76, 84, _, 81, _,
  77, _, 81, _, 79, _, 76, _,
  74, _, 77, _, 76, _, 74, _,
  72, _, 67, _, 72, _, _, _
];
const OLD_ROOTS = [48, 53, 55, 48, 45, 53, 55, 48];
function oldStep(i) {
  const ev = [], beat = i % 8;
  if (OLD_MELODY[i]) ev.push({ midi: OLD_MELODY[i], len: 0.9, type: 'square', vol: 0.06 });
  if (beat % 2 === 0) {
    ev.push({ midi: OLD_ROOTS[Math.floor(i / 8)] + (beat === 2 || beat === 6 ? 7 : 0), len: 1.6, type: 'triangle', vol: 0.22 });
  }
  return ev;
}
const plain = function (x) { return JSON.parse(JSON.stringify(x)); };

t('เพลงเมนูตรงกับสูตรเดิมทุก event', function () {
  assert.strictEqual(SONGS.menu.steps, 64);
  let count = 0;
  for (let i = 0; i < 64; i++) {
    const ev = plain(CQ.songStep(SONGS.menu, i));
    assert.deepStrictEqual(ev, oldStep(i), 'step ' + i);
    count += ev.length;
  }
  return count + ' โน้ต';
});

t('BPM ของทั้งสามเพลง', function () {
  assert.strictEqual(SONGS.menu.bpm, 132);
  assert.strictEqual(SONGS.hauntedExplore.bpm, 84);
  assert.strictEqual(SONGS.hauntedBoss.bpm, 174);
});

// ── สองเพลงใหม่ ──
// คอร์ดที่ตั้งใจไว้ของแต่ละห้อง (เขียนแยกจาก js/songs.js เพื่อจับโน้ตที่พิมพ์ผิด)
const CHORDS = {
  Gm: [7, 10, 2], Eb: [3, 7, 10], Cm: [0, 3, 7], D7: [2, 6, 9, 0], Ab: [8, 0, 3], Bb: [10, 2, 5], F: [5, 9, 0],
  Dm: [2, 5, 9], A7: [9, 1, 4, 7], C: [0, 4, 7]
};
const PLAN = {
  hauntedExplore: ('Gm Eb Cm D7 Gm Eb Ab D7  Gm Eb Cm D7 Gm Ab D7 Gm ' +
                   'Bb F Eb Bb Cm Gm Ab D7  Gm Eb Cm D7 Gm Cm Ab D7').split(/\s+/),
  hauntedBoss: ('Dm Dm Eb A7 Dm Bb Gm A7  Dm Dm Eb A7 Dm Bb A7 Dm ' +
                'Bb C Dm Dm Gm Eb A7 A7  Dm Dm Eb A7 Bb Gm Eb A7').split(/\s+/)
};
// คู่ครึ่งเสียงที่ตั้งใจให้ชน: '<เพลง>:<step>' → เหตุผล (ตอนนี้ไม่มี)
const DELIBERATE = {};

/** โน้ตที่ยังดังอยู่ที่ step i (วนรอบเพลง) พร้อม vol ณ ตอนนั้นตาม envelope ของ toneAt */
function sounding(song, i) {
  const out = [];
  song.voices.forEach(function (v, vi) {
    for (let back = 0; back < v.len; back++) {
      const m = v.notes[(i - back + song.steps) % song.steps];
      // toneAt ลดเสียงแบบ exponential จาก v.vol ถึง 0.0001 ตลอดความยาวโน้ต
      if (m) out.push({ v: vi, midi: m, back: back, vol: v.vol * Math.pow(0.0001 / v.vol, Math.max(0, back / v.len - (v.hold || 0)) / (1 - (v.hold || 0))) });
    }
  });
  return out;
}

const CLASH_DB = 20; // โน้ตที่เบากว่าอีกตัวเกินนี้ถือว่าถูกกลบ
/** คู่โน้ตต่างแนวที่ห่างกันครึ่งเสียง (ไม่สนคู่แปด) และดังใกล้เคียงกันพอให้ได้ยินว่าชน ณ step เดียวกัน */
function findClashes(song) {
  const out = [];
  for (let i = 0; i < song.steps; i++) {
    const s = sounding(song, i);
    s.forEach(function (a, x) {
      s.slice(x + 1).forEach(function (b) {
        const d = Math.abs(a.midi - b.midi) % 12;
        const db = 20 * Math.abs(Math.log10(a.vol / b.vol));
        if (a.v !== b.v && (d === 1 || d === 11) && db <= CLASH_DB) {
          out.push({ step: i, held: a.back + b.back > 0, info: 'step ' + i + ' (' + a.midi + ',' + b.midi + ') ต่างกัน ' + db.toFixed(1) + ' dB' });
        }
      });
    });
  }
  return out;
}

t('ตัวตรวจครึ่งเสียงจับโน้ตที่ชนกับหางเสียงของโน้ตก่อนหน้าได้', function () {
  // จงใจใส่เสียงสะท้อนสูงกว่าเบสครึ่งเสียง ช้ากว่าเบส 1 step ทุกห้อง
  const song = plain(SONGS.hauntedExplore);
  const bass = song.voices[1].notes, ghost = song.voices[4];
  ghost.notes = bass.map(function (m, i) { const b = i % 8 === 1 ? bass[i - 1] : 0; return b && b + 37; });
  const hit = findClashes(song).filter(function (c) { return c.held; }).map(function (c) { return c.step; });
  for (let i = 1; i < song.steps; i += 8) assert.ok(hit.indexOf(i) >= 0, 'จับไม่ได้ที่ step ' + i);
  return song.steps / 8 + ' ห้อง';
});

Object.keys(PLAN).forEach(function (id) {
  const song = SONGS[id], plan = PLAN[id];
  const chordAt = function (i) { return CHORDS[plan[Math.floor(i / 8) % plan.length]]; };
  const inChord = function (m, i) { return chordAt(i).indexOf(m % 12) >= 0; };

  t(id + ': รูปแบบข้อมูล ช่วงเสียง และไม่มีช่วงเงียบเกิน 8 step', function () {
    assert.ok(song.steps >= 128 && song.steps % 8 === 0, 'steps ' + song.steps);
    assert.ok(song.voices.length >= 3, 'voices ' + song.voices.length);
    song.voices.forEach(function (v, vi) {
      assert.strictEqual(v.notes.length, song.steps, 'voice ' + vi + ' ยาว ' + v.notes.length);
      v.notes.forEach(function (m, i) { assert.ok(m === 0 || (Number.isInteger(m) && m >= 28 && m <= 96), 'voice ' + vi + ' step ' + i + ': ' + m); });
    });
    let gap = 0, worst = 0;
    for (let i = 0; i < song.steps * 2; i++) {
      gap = CQ.songStep(song, i % song.steps).length ? 0 : gap + 1;
      worst = Math.max(worst, gap);
    }
    assert.ok(worst <= 8, 'เงียบ ' + worst + ' step');
    return song.steps / 8 + ' ห้อง ' + song.voices.length + ' แนว เงียบนานสุด ' + worst + ' step';
  });

  // ผลรวม vol ของทุกโน้ตที่ยังดังอยู่ ณ ต้น step โดยหางโน้ตนับตามที่ลดลงแล้ว เพราะ envelope ลดลงตลอดความยาวโน้ต
  // จุดที่ดังที่สุดจึงอยู่ต้น step เสมอ คุมไว้ที่ 0.6 ให้เหลือที่ว่างกับเสียงเอฟเฟกต์และไม่ให้เสียงแตก
  t(id + ': vol รวม (คิดการลดเสียง) ไม่เกิน 0.6', function () {
    let worst = 0;
    for (let i = 0; i < song.steps; i++) {
      worst = Math.max(worst, sounding(song, i).reduce(function (s, e) { return s + e.vol; }, 0));
    }
    assert.ok(worst <= 0.6 + 1e-9, 'vol รวม ' + worst);
    return 'สูงสุด ' + worst.toFixed(3);
  });

  t(id + ': ทำนองบนจังหวะหนักอยู่ในคอร์ดหรือเกลาทีละขั้น', function () {
    assert.strictEqual(plan.length * 8, song.steps, 'จำนวนห้อง');
    const lead = song.voices[0].notes;
    let chordal = 0, stepwise = 0;
    for (let i = 0; i < song.steps; i += 4) {
      if (!lead[i]) continue;
      if (inChord(lead[i], i)) { chordal++; continue; }
      let j = i + 1;
      while (!lead[j % song.steps]) j++;
      const next = lead[j % song.steps];
      assert.ok(Math.abs(next - lead[i]) <= 2 && inChord(next, j), 'step ' + i + ': โน้ต ' + lead[i] + ' ไม่เข้าคอร์ดและไม่เกลา');
      stepwise++;
    }
    const used = lead.filter(Boolean);
    return 'ในคอร์ด ' + chordal + ' เกลา ' + stepwise + ' ช่วงเสียง ' + Math.min.apply(null, used) + '–' + Math.max.apply(null, used);
  });

  t(id + ': เบสลงโน้ตพื้นคอร์ดต้นห้อง และรอบเพลงต่อกันด้วย V→i', function () {
    const bass = song.voices[1].notes;
    plan.forEach(function (c, bar) { assert.strictEqual(bass[bar * 8] % 12, CHORDS[c][0], 'ห้อง ' + (bar + 1) + ' ' + c); });
    const tonic = CHORDS[plan[0]][0], last = CHORDS[plan[plan.length - 1]];
    assert.strictEqual((last[0] - tonic + 12) % 12, 7, 'ห้องสุดท้ายต้องเป็นคอร์ด V');
    assert.ok(last.indexOf((tonic + 11) % 12) >= 0, 'คอร์ด V ต้องมี leading tone');
    let inner = 0;
    for (let b = 1; b < plan.length; b++) if (plan[b] === plan[0] && plan[b - 1] === plan[plan.length - 1]) inner++;
    assert.ok(inner > 0, 'ไม่มี cadence V→i ในเพลง');
    return 'V→i ในเพลง ' + inner + ' ครั้ง + รอยต่อ';
  });

  t(id + ': ไม่มีสองแนวชนกันครึ่งเสียง รวมหางเสียงที่ดังในช่วง ' + CLASH_DB + ' dB ของกัน', function () {
    const clashes = findClashes(song).filter(function (c) { return !DELIBERATE[id + ':' + c.step]; });
    assert.strictEqual(clashes.length, 0, clashes.map(function (c) { return c.info; }).join(' · '));
    return 'ยกเว้นที่ตั้งใจ ' + Object.keys(DELIBERATE).length + ' จุด';
  });
});

// ── ตัวเล่นเพลง ──
/** เรียก startMusic แล้วเดินเวลาไป sec วินาที คืน { t0: เวลาของ step แรก, notes } */
function play(id, sec) {
  const t0 = now + 0.06;
  log = [];
  Sound.startMusic(undefined, id);
  const first = log;
  return { t0: t0, notes: first.concat(run(sec)) };
}
/** โน้ตที่เล่นต้องตรงกับสูตรเมนูเดิม เริ่มที่ step from จังหวะเร็ว mul เท่า แล้วคืน step ถัดไปที่ยังไม่ได้เล่น */
function expectMenu(got, from, mul) {
  const step = 60 / OLD_BPM / 2 / mul;
  const count = Math.ceil((now + 0.2 - got.t0) / step); // ตัวเล่นจองโน้ตล่วงหน้า 0.2 วินาที
  let k = 0;
  for (let i = 0; i < count; i++) {
    oldStep((from + i) % 64).forEach(function (e) {
      const g = got.notes[k++], at = 'step ' + (from + i) % 64;
      assert.ok(g, 'ขาดโน้ต ' + at);
      near(g.t, got.t0 + i * step, 'เวลา ' + at);
      near(g.freq, freq(e.midi), 'เสียง ' + at);
      near(g.dur, step * e.len, 'ความยาว ' + at);
      assert.strictEqual(g.type, e.type);
      assert.strictEqual(g.vol, e.vol);
    });
  }
  assert.strictEqual(k, got.notes.length, 'จำนวนโน้ต');
  return (from + count) % 64;
}

t('startMusic() เล่นเพลงเมนู พักแล้วเล่นต่อ และเร่งจังหวะได้เหมือนเดิม', function () {
  Sound.unlock();
  let next = expectMenu(play(undefined, 16), 0, 1); // เกินหนึ่งรอบเพลง
  assert.strictEqual(Sound.songId, 'menu');
  Sound.stopMusic(true);
  assert.strictEqual(run(1).length, 0, 'หยุดแล้วต้องเงียบ');
  next = expectMenu(play(undefined, 2), next, 1);
  Sound.stopMusic(true);
  Sound.setTempo(1.3);
  expectMenu(play(undefined, 2), next, 1.3);
  Sound.setTempo(1);
});

t('เปลี่ยนเพลงแล้วเริ่มที่ step 0 เรียกเพลงเดิมซ้ำไม่เริ่มใหม่ และเสียงไม่ซ้อนกัน', function () {
  const boss = SONGS.hauntedBoss, bs = 60 / SONGS.hauntedBoss.bpm / 2;
  const lastOld = Math.max.apply(null, log.map(function (g) { return g.t; }));
  const got = play('hauntedBoss', 1).notes.concat(play('hauntedBoss', 1).notes);
  assert.strictEqual(Sound.songId, 'hauntedBoss');
  assert.strictEqual(timers.filter(Boolean).length, 1, 'มีตัวจับเวลาเดียว');
  const t0 = got[0].t;
  assert.ok(t0 > lastOld, 'เพลงใหม่ต้องเริ่มหลังโน้ตสุดท้ายที่จองไว้ของเพลงเก่า');
  const steps = Math.round((got[got.length - 1].t - t0) / bs) + 1;
  let k = 0;
  for (let i = 0; i < steps; i++) {
    CQ.songStep(boss, i).forEach(function (e) {
      near(got[k].t, t0 + i * bs, 'เวลา step ' + i);
      near(got[k].freq, freq(e.midi), 'เสียง step ' + i);
      k++;
    });
  }
  assert.strictEqual(k, got.length, 'จำนวนโน้ต');
  Sound.stopMusic(true);
  expectMenu(play(undefined, 2), 0, 1);
  assert.strictEqual(Sound.songId, 'menu');
  Sound.stopMusic();
});

t('ชื่อเพลงที่ไม่มีจริงไม่ทำให้เกมล้ม และไม่กระทบเพลงที่เล่นหรือพักอยู่', function () {
  const bad = ['nope', 'toString'];
  bad.forEach(function (id) { Sound.startMusic(undefined, id); });
  assert.strictEqual(timers.filter(Boolean).length, 0, 'ตอนหยุดอยู่ต้องไม่เริ่มเล่น');
  assert.strictEqual(Sound.songId, 'menu');
  Sound.startMusic(undefined, 'hauntedBoss'); // ให้เพลงเมนูครั้งถัดไปเริ่มที่ step 0
  Sound.stopMusic(true);
  const got = play(undefined, 1);
  bad.forEach(function (id) { Sound.startMusic(undefined, id); });
  assert.strictEqual(Sound.songId, 'menu');
  log = [];
  got.notes = got.notes.concat(run(2));
  expectMenu(got, 0, 1);
  Sound.stopMusic();
});

t('stopMusic() ให้เพลงของสเตจเริ่มจากต้น ส่วนพักไว้และเพลงเมนูเล่นต่อจากเดิม', function () {
  const bs = 60 / SONGS.hauntedBoss.bpm / 2;
  /** โน้ตชุดแรกที่ถูกสั่งต้องเป็น step i ของเพลงบอส */
  const firstIs = function (got, i) {
    const want = CQ.songStep(SONGS.hauntedBoss, i).map(function (e) { return freq(e.midi); });
    assert.deepStrictEqual(got.notes.filter(function (g) { return Math.abs(g.t - got.t0) < 1e-9; }).map(function (g) { return g.freq; }), plain(want), 'step ' + i);
  };
  const booked = function (got) { return Math.round((Math.max.apply(null, got.notes.map(function (g) { return g.t; })) - got.t0) / bs) + 1; };
  Sound.stopMusic();
  const a = play('hauntedBoss', 1);
  firstIs(a, 0);
  Sound.stopMusic(true);
  const b = play('hauntedBoss', 1);
  firstIs(b, booked(a)); // พักแล้วเล่นต่อ
  Sound.stopMusic();
  firstIs(play('hauntedBoss', 1), 0);
  Sound.stopMusic(true);
  Sound.stopMusic(); // พักอยู่แล้วหยุดจริง (เช่นเริ่มเกมใหม่จากเมนูหยุดเกม)
  firstIs(play('hauntedBoss', 1), 0);
  Sound.stopMusic();

  const first = play(undefined, 2); // เปลี่ยนเพลง เมนูจึงเริ่มที่ step 0
  const next = expectMenu(first, 0, 1);
  Sound.stopMusic();
  expectMenu(play(undefined, 2), next, 1);
  Sound.stopMusic();
});

console.log('\nผ่านทั้งหมด ' + n + ' ข้อ');
