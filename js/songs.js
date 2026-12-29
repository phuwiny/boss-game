/*
 * Coin Quest — โน้ตเพลงสังเคราะห์ (ข้อมูลล้วน ตัวเล่นอยู่ใน js/audio.js)
 *
 * เพลง = { bpm, steps, voices } โดย 1 step = เขบ็ต 1 ชั้น และ 8 step = 1 ห้อง
 * แนวเสียง (voice) = { type: รูปคลื่น, vol: ความดัง, len: ความยาวโน้ตเป็นจำนวน step, notes: เลข MIDI ต่อ step (0 = เงียบ) }
 * voices[0] คือทำนอง voices[1] คือเบส
 */
(function (root) {
  'use strict';
  const CQ = root.CQ = root.CQ || {};
  const _ = 0;

  /** ต่อห้องตามผังคอร์ด: plan = ชื่อห้องคั่นด้วยช่องว่าง, table[ชื่อ] = โน้ต 8 step ของห้องนั้น ('.' = ห้องว่าง) */
  function bars(plan, table) {
    return plan.trim().split(/\s+/).reduce(function (out, name) {
      return out.concat(name === '.' ? [_, _, _, _, _, _, _, _] : table[name]);
    }, []);
  }

  /** เติม tag ท้ายชื่อทุกห้องของท่อน part ในผัง plan เพื่อให้ท่อนนั้นใช้ลายโน้ตของตัวเอง */
  function tagPart(plan, part, tag) {
    return plan.replace(part, part.replace(/\S+/g, '$&' + tag));
  }

  // ── เพลงเมนู (C major) ──────────────────────────────────────────
  const menu = {
    bpm: 132,
    steps: 64,
    voices: [
      { type: 'square', vol: 0.06, len: 0.9, notes: [
        72, 76, 79, 76, 84, _, 79, _,
        69, 72, 77, 72, 81, _, 77, _,
        67, 71, 74, 71, 79, _, 74, _,
        72, 76, 79, 84, 88, _, _, _,
        72, 76, 79, 76, 84, _, 81, _,
        77, _, 81, _, 79, _, 76, _,
        74, _, 77, _, 76, _, 74, _,
        72, _, 67, _, 72, _, _, _
      ] },
      { type: 'triangle', vol: 0.22, len: 1.6, notes: bars('C F G C Am F G C', {
        C: [48, _, 55, _, 48, _, 55, _],
        F: [53, _, 60, _, 53, _, 60, _],
        G: [55, _, 62, _, 55, _, 62, _],
        Am: [45, _, 52, _, 45, _, 52, _]
      }) }
    ]
  };

  // ── สเตจ 4: สำรวจ (G minor, 32 ห้อง A A' B A'') ────────────────────
  // ทำนองหลัก "ย่องแล้วสะดุ้ง": ขั้น 3–5–♯4–5–1 แล้วหยุดฟังเสียงสะท้อน ห้อง A♭ (♭II) ทำให้หลอน
  const EXPLORE_B = 'Bb F Eb Bb Cm Gm Ab D7';
  const EXPLORE_PLAN = 'Gm Eb Cm D7 Gm Eb Ab D7  Gm Eb Cm D7 Gm Ab D7 Gm  ' + EXPLORE_B + '  Gm Eb Cm D7 Gm Cm Ab D7';
  const hauntedExplore = {
    bpm: 84,
    steps: 256,
    voices: [
      // ทำนอง: กล่องดนตรี
      { type: 'triangle', vol: 0.235, len: 2.4, hold: 0.075, notes: [
        // A
        70, _, 74, 73, 74, _, 79, _,
        75, _, _, _, _, _, _, _,
        75, _, 79, 78, 79, _, 84, _,
        81, _, _, 78, _, _, _, _,
        70, _, 74, 73, 74, _, 79, _,
        82, _, _, 79, 75, _, _, _,
        72, _, 75, 74, 75, _, 80, _,
        78, _, _, _, 74, _, _, _,
        // A'
        70, _, 74, 73, 74, _, 82, _,
        79, _, _, _, _, _, 75, _,
        75, _, 79, 78, 79, _, 75, _,
        74, _, _, 72, 69, _, _, _,
        70, _, 74, 73, 74, _, 79, _,
        80, _, _, 79, 75, _, _, _,
        72, _, _, 70, 69, _, 66, _,
        67, _, _, _, _, _, _, _,
        // B (ออกไปทาง B♭ major ให้สว่างและขี้เล่นขึ้น)
        77, _, _, _, 74, _, 77, _,
        81, _, _, 79, 77, _, _, _,
        79, _, _, _, 75, _, 79, _,
        82, _, _, 79, 77, _, _, _,
        75, _, _, 74, 72, _, 75, _,
        74, _, _, _, 70, _, 74, _,
        72, _, _, 75, 80, _, _, _,
        78, _, _, _, 81, _, 78, _,
        // A''
        70, _, 74, 73, 74, _, 79, _,
        75, _, _, _, _, _, _, _,
        75, _, 79, 78, 79, _, 84, _,
        81, _, _, 78, _, _, _, _,
        82, _, _, _, 79, _, 74, _,
        75, _, 79, 78, 79, _, 84, _,
        84, _, _, 82, 80, _, 75, _,
        74, _, _, _, _, _, _, _
      ] },
      // เบส: ย่องเท้าบนจังหวะ 1 และ 3
      { type: 'triangle', vol: 0.165, len: 2.4, notes: bars(EXPLORE_PLAN.replace(/D7$/, 'D7end'), {
        Gm: [43, _, _, _, 50, _, _, _],
        Eb: [51, _, _, _, 46, _, _, _],
        Cm: [48, _, _, _, 43, _, _, _],
        D7: [50, _, _, _, 45, _, _, 42],
        Ab: [44, _, _, _, 51, _, _, _],
        Bb: [46, _, _, _, 53, _, _, _],
        F: [41, _, _, _, 48, _, _, _],
        D7end: [50, _, 48, _, 45, _, 42, _]
      }) },
      // คอร์ดดีดสั้นบนจังหวะ 2 และ 4 (สองแนว) ท่อน B กระจายเป็นสองเสียงไล่กัน
      { type: 'triangle', vol: 0.07, len: 0.9, notes: bars(EXPLORE_PLAN, {
        Gm: [_, _, 58, _, _, _, 58, _],
        Eb: [_, _, 58, _, _, _, 58, _],
        Cm: [_, _, 60, _, _, _, 60, _],
        D7: [_, _, 60, _, _, _, 60, _],
        Ab: [_, _, 60, _, _, _, 60, _],
        Bb: [_, _, 58, _, _, _, 58, _],
        F: [_, _, 57, _, _, _, 57, _]
      }) },
      { type: 'triangle', vol: 0.07, len: 0.9, notes: bars(tagPart(EXPLORE_PLAN, EXPLORE_B, '_roll'), {
        Gm: [_, _, 62, _, _, _, 62, _],
        Eb: [_, _, 63, _, _, _, 63, _],
        Cm: [_, _, 63, _, _, _, 63, _],
        D7: [_, _, 66, _, _, _, 66, _],
        Ab: [_, _, 63, _, _, _, 63, _],
        Bb_roll: [_, _, _, 62, _, _, _, 62],
        F_roll: [_, _, _, 60, _, _, _, 60],
        Eb_roll: [_, _, _, 63, _, _, _, 63],
        Cm_roll: [_, _, _, 67, _, _, _, 63],
        Gm_roll: [_, _, _, 62, _, _, _, 62],
        Ab_roll: [_, _, _, 63, _, _, _, 63],
        D7_roll: [_, _, _, 66, _, _, _, 66]
      }) },
      // เสียงสะท้อนของผี: ล้อช่วง "สะดุ้ง" (5–♯4–5) ตอนทำนองหยุด
      { type: 'sine', vol: 0.068, len: 2.4, notes: bars(
        '. Eb . D7 . . . D7  . Eb . D7 . . . Gm  . F . Bb . . . .  . Eb . D7 . . . D7end', {
          Eb: [_, _, 82, 81, 82, _, _, _],
          D7: [_, _, _, _, _, 81, 80, 81],
          Gm: [_, _, 86, 85, 86, _, 91, _],
          F: [_, _, _, _, _, _, 84, _],
          Bb: [_, _, _, _, _, _, 86, _],
          D7end: [_, _, 81, 80, 81, _, _, _]
        }) }
    ]
  };

  // ── สเตจ 4: สู้ราชาฟักทอง (D minor, 32 ห้อง A A' B A'') ────────────
  // ทำนองหลักเน้นจังหวะ 3+3+2: ขั้น 1–3–2 แล้ว 5–♯4–5 (เสียงสะดุ้งเดียวกับเพลงสำรวจ)
  const BOSS_B = 'Bb C Dm Dm Gm Eb A7 A7walk';
  const BOSS_PLAN = 'Dm Dm Eb A7 Dm Bb Gm A7walk  Dm Dm Eb A7 Dm Bb A7 Dm  ' + BOSS_B + '  Dm Dm Eb A7 Bb Gm Eb A7walk';
  const hauntedBoss = {
    bpm: 174,
    steps: 256,
    voices: [
      { type: 'square', vol: 0.072, len: 2.6, hold: 0.075, notes: [
        // A
        74, _, _, 77, _, _, 76, _,
        81, _, _, 80, 81, _, _, _,
        75, _, _, 79, _, _, 77, _,
        76, _, _, 79, _, _, 73, _,
        74, _, _, 77, _, _, 76, _,
        82, _, _, 79, 77, _, 74, _,
        79, _, _, 82, _, _, 81, _,
        79, _, 76, _, 73, _, 69, _,
        // A'
        74, _, 74, 77, _, _, 76, _,
        81, _, _, 80, 81, _, 86, _,
        82, _, _, 79, 75, _, 79, _,
        76, _, _, 79, _, _, 73, _,
        74, _, 74, 77, _, _, 76, _,
        77, _, _, 82, _, _, 79, _,
        79, _, 77, _, 76, _, 73, _,
        74, _, _, _, 69, _, 74, _,
        // B (โน้ตยาวไต่ขึ้นทีละขั้น B♭–C–Dm)
        77, _, _, _, 82, _, _, _,
        79, _, _, _, 84, _, _, _,
        81, _, _, _, 86, _, _, _,
        _, _, 81, _, 77, _, 74, _,
        82, _, _, 81, 79, _, 74, _,
        79, _, _, 77, 75, _, 70, _,
        73, _, _, _, 76, _, 79, _,
        81, _, 79, _, 76, _, 73, _,
        // A''
        74, _, _, 77, _, _, 76, _,
        81, _, _, 80, 81, _, 77, _,
        75, _, _, 79, _, _, 77, _,
        76, _, _, 79, _, _, 73, _,
        74, _, _, 77, _, _, 82, _,
        79, _, _, 82, _, _, 81, _,
        79, _, _, 82, _, _, 79, _,
        81, _, 79, _, 76, _, 73, _
      ] },
      // เบสเดิน: พื้น–คู่แปด–พื้นพื้น–ห้า–คู่แปด ห้อง walk ไต่ A–C♯ ขึ้นหา D
      { type: 'triangle', vol: 0.175, len: 1.35, notes: bars(BOSS_PLAN, {
        Dm: [38, _, 50, 38, 38, _, 45, 50],
        Eb: [39, _, 51, 39, 39, _, 46, 51],
        A7: [45, _, 57, 45, 45, _, 52, 57],
        Bb: [46, _, 58, 46, 46, _, 53, 58],
        Gm: [43, _, 55, 43, 43, _, 50, 55],
        C: [48, _, 60, 48, 48, _, 55, 60],
        A7walk: [45, _, 52, 45, 49, _, 45, 49]
      }) },
      // กระจายคอร์ดทุก step กลุ่ม 3+3+2 ให้เพลงพุ่งไปข้างหน้า
      { type: 'square', vol: 0.032, len: 1.05, notes: bars(BOSS_PLAN.replace(/walk/g, ''), {
        Dm: [62, 65, 69, 62, 65, 69, 62, 69],
        Eb: [63, 67, 70, 63, 67, 70, 63, 70],
        A7: [61, 64, 67, 61, 64, 67, 61, 67],
        Bb: [62, 65, 70, 62, 65, 70, 62, 70],
        Gm: [62, 67, 70, 62, 67, 70, 62, 67],
        C: [60, 64, 67, 60, 64, 67, 60, 67]
      }) },
      // สแตบสั้นบนจังหวะ 2 และ 4 แทนกลองสแนร์
      { type: 'sawtooth', vol: 0.08, len: 0.8, notes: bars(BOSS_PLAN.replace(/walk/g, ''), {
        Dm: [_, _, 65, _, _, _, 62, _],
        Eb: [_, _, 67, _, _, _, 63, _],
        A7: [_, _, 67, _, _, _, 61, _],
        Bb: [_, _, 58, _, _, _, 65, _],
        Gm: [_, _, 70, _, _, _, 62, _],
        C: [_, _, 64, _, _, _, 67, _]
      }) },
      // เสียงตุบต่ำแทนกระเดื่อง ท่อน B ลงทุกจังหวะ
      { type: 'sine', vol: 0.18, len: 1.1, slide: 34, notes: bars(tagPart(BOSS_PLAN, BOSS_B, '_4').replace(/walk/g, ''), {
        Dm: [38, _, _, _, 38, _, _, _],
        Eb: [39, _, _, _, 39, _, _, _],
        A7: [33, _, _, _, 33, _, _, _],
        Bb: [34, _, _, _, 34, _, _, _],
        Gm: [31, _, _, _, 31, _, _, _],
        Bb_4: [34, _, 34, _, 34, _, 34, _],
        C_4: [36, _, 36, _, 36, _, 36, _],
        Dm_4: [38, _, 38, _, 38, _, 38, _],
        Gm_4: [31, _, 31, _, 31, _, 31, _],
        Eb_4: [39, _, 39, _, 39, _, 39, _],
        A7_4: [33, _, 33, _, 33, _, 33, _]
      }) }
    ]
  };

  // Soft bell replies in the gaps, with a higher answer on the final repeat.
  const chimes = hauntedExplore.voices[1].notes.map(function (note, i, bass) {
    const beat = i % 8;
    if (beat === 2 && i % 16 < 8) return bass[i - 2] + 36;
    if (beat === 6 && i >= 64 && i % 16 >= 8 && bass[i - 6] !== 50) return bass[i - 2] + (i >= 192 ? 36 : 24);
    return 0;
  });
  hauntedExplore.voices.push({ type: 'sine', vol: 0.062, len: 3.6, notes: chimes });

  // Short brass accents in 3+3+2. Leave space in the bridge, then double the last hit.
  const stabs = hauntedBoss.voices[1].notes.map(function (note, i, bass) {
    const beat = i % 8;
    if (i >= 128 && i < 192 && beat !== 0) return 0;
    if (beat === 0 || beat === 3 || beat === 6 || (i >= 192 && beat === 7)) {
      return bass[i - beat] + (beat === 6 ? 24 : 12);
    }
    return 0;
  });
  hauntedBoss.voices.push({ type: 'sawtooth', vol: 0.045, len: 1.5, notes: stabs });

  // Syncopated kick pickups and a short, falling metallic tick on the offbeats.
  const kick = hauntedBoss.voices[4].notes;
  const ticks = kick.map(function (root, i) {
    const beat = i % 8, bar = Math.floor(i / 8);
    if ((beat === 3 && bar % 2 === 1) || (beat === 7 && (bar % 4 === 3 || bar >= 24))) {
      kick[i] = kick[i - beat];
    }
    return beat % 2 || (bar % 8 === 7 && beat >= 4) ? hauntedBoss.voices[2].notes[i] + 24 : 0;
  });
  hauntedBoss.voices.push({ type: 'square', vol: 0.014, len: 0.32, slide: 540, notes: ticks });

  CQ.SONGS = { menu: menu, hauntedExplore: hauntedExplore, hauntedBoss: hauntedBoss };

  /** โน้ตที่เริ่มดังใน step ที่ i ของเพลง */
  CQ.songStep = function (song, i) {
    const out = [];
    song.voices.forEach(function (v) {
      if (!v.notes[i]) return;
      const n = { midi: v.notes[i], len: v.len, type: v.type, vol: v.vol };
      if (v.slide) n.slide = v.slide; // end frequency in Hz
      if (v.hold) n.hold = v.hold; // fraction of the note held at peak
      out.push(n);
    });
    return out;
  };
})(window);
