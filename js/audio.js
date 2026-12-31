/*
 * Coin Quest — เสียง (เสียงเอฟเฟกต์และเพลงจาก js/songs.js สังเคราะห์ด้วย Web Audio API
 * เฉพาะสเตจที่ระบุ music ไว้จะเล่นไฟล์เพลงผ่าน <audio> แทน เพื่อให้เปิดผ่าน file:// ได้เหมือนเดิม)
 */
(function (root) {
  'use strict';
  const CQ = root.CQ = root.CQ || {};

  const store = {
    get: function (k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { root.localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  };
  CQ.store = store;

  const SFX_VOL = 0.55;
  const MUSIC_VOL = 0.14;
  const TRACK_VOL = 0.2; // ความดังของไฟล์เพลง (<audio>.volume)

  let ac = null;
  let sfxBus = null;
  let musicBus = null;
  let noiseBuf = null;
  let sfxOn = store.get('coinquest.sfx') !== '0';
  let musicOn = store.get('coinquest.music') !== '0';

  function unlock() {
    if (!ac) {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      try { ac = new AC(); } catch (e) { return; }
      const master = ac.createGain();
      master.gain.value = 0.9;
      master.connect(ac.destination);
      sfxBus = ac.createGain();
      sfxBus.gain.value = sfxOn ? SFX_VOL : 0;
      sfxBus.connect(master);
      musicBus = ac.createGain();
      musicBus.gain.value = musicOn ? MUSIC_VOL : 0;
      musicBus.connect(master);
      noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.5), ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
  }

  function toneAt(t0, freq, dur, o) {
    o = o || {};
    const bus = o.bus || sfxBus;
    const osc = bus.context.createOscillator();
    const g = bus.context.createGain();
    const vol = o.vol || 0.2;
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + (o.attack || 0.005));
    if (o.hold) g.gain.setValueAtTime(vol, t0 + dur * o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(bus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function tone(freq, dur, o) {
    if (!ac || !sfxOn) return;
    toneAt(ac.currentTime + ((o && o.delay) || 0), freq, dur, o);
  }

  function noise(dur, vol, cutoff) {
    if (!ac || !sfxOn) return;
    const t0 = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(sfxBus);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  const sfx = {
    jump: function () { tone(330, 0.15, { vol: 0.09, slide: 700 }); },
    land: function () { noise(0.06, 0.12, 500); },
    bonk: function () { tone(140, 0.08, { type: 'triangle', vol: 0.2 }); },
    coin: function () {
      tone(988, 0.08, { vol: 0.11 });
      tone(1319, 0.3, { vol: 0.11, delay: 0.075 });
    },
    secret: function () {
      [784, 1175, 1568].forEach(function (f, i) { tone(f, 0.16, { type: 'triangle', vol: 0.22, delay: i * 0.06 }); });
    },
    secretPath: function () {
      [659, 880, 1109, 1319].forEach(function (f, i) { tone(f, 0.35, { type: 'sine', vol: 0.16, delay: i * 0.11 }); });
    },
    stomp: function () {
      tone(260, 0.14, { type: 'triangle', vol: 0.35, slide: 70 });
      noise(0.08, 0.18, 1400);
    },
    spring: function () { tone(160, 0.38, { type: 'sine', vol: 0.32, slide: 880 }); },
    die: function () {
      tone(620, 0.55, { vol: 0.11, slide: 80 });
      noise(0.25, 0.15, 900);
    },
    checkpoint: function () {
      [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.18, { type: 'triangle', vol: 0.25, delay: i * 0.07 }); });
    },
    win: function () {
      const seq = [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.36], [784, 0.54], [1047, 0.66]];
      seq.forEach(function (n, i) { tone(n[0], i === seq.length - 1 ? 0.7 : 0.16, { vol: 0.13, delay: n[1] }); });
      seq.forEach(function (n) { tone(n[0] / 2, 0.2, { type: 'triangle', vol: 0.2, delay: n[1] }); });
    },
    click: function () { tone(660, 0.05, { type: 'triangle', vol: 0.15 }); },
    airjump: function () {
      tone(520, 0.16, { type: 'sine', vol: 0.18, slide: 1150 });
      noise(0.12, 0.08, 3000);
    },
    powerup: function () {
      [523, 659, 784, 1047, 1319, 1568].forEach(function (f, i) { tone(f, 0.12, { vol: 0.1, delay: i * 0.05 }); });
    },
    powerdown: function () {
      [784, 587, 440].forEach(function (f, i) { tone(f, 0.14, { type: 'triangle', vol: 0.2, delay: i * 0.09 }); });
    },
    zap: function () {
      tone(900, 0.18, { vol: 0.12, slide: 220 });
      noise(0.1, 0.2, 2500);
    },
    tick: function () { tone(1175, 0.07, { type: 'triangle', vol: 0.28 }); },
    // หมูป่าสลบ: เสียงกระแทกต่ำ + เสียงหวีดลงแบบมึนงง
    stun: function () {
      tone(180, 0.16, { type: 'triangle', vol: 0.35, slide: 60 });
      noise(0.08, 0.16, 1100);
      tone(1400, 0.3, { type: 'sine', vol: 0.08, slide: 700, delay: 0.08 });
    },
    // Aclaire กันตาย: เสียงโล่แตก
    guard: function () {
      tone(1568, 0.22, { type: 'triangle', vol: 0.22, slide: 784 });
      tone(1047, 0.3, { type: 'triangle', vol: 0.18, delay: 0.06 });
      noise(0.16, 0.14, 4000);
    },
    // Mew เริ่มลอยตัว
    float: function () { tone(660, 0.22, { type: 'sine', vol: 0.12, slide: 990 }); },
    // ── Boss Stage ──
    shoot: function (kind) {
      if (kind === 'wind') {
        noise(0.09, 0.1, 5000);
        tone(880, 0.08, { type: 'sine', vol: 0.09, slide: 1700 });
      } else if (kind === 'fire') {
        tone(240, 0.2, { type: 'sawtooth', vol: 0.08, slide: 120 });
        noise(0.16, 0.14, 1300);
      } else {
        tone(1250, 0.07, { vol: 0.05, slide: 1900 });
      }
    },
    hurt: function () {
      tone(520, 0.22, { vol: 0.12, slide: 200 });
      noise(0.12, 0.16, 1200);
    },
    heart: function () {
      [659, 880, 1175].forEach(function (f, i) { tone(f, 0.14, { type: 'triangle', vol: 0.24, delay: i * 0.07 }); });
    },
    rockCrack: function () { noise(0.1, 0.1, 2600); },
    rockBreak: function () {
      noise(0.22, 0.2, 700);
      tone(120, 0.16, { type: 'triangle', vol: 0.25, slide: 60 });
    },
    roar: function () {
      tone(110, 0.9, { type: 'sawtooth', vol: 0.14, slide: 55 });
      tone(82, 0.9, { type: 'square', vol: 0.08, slide: 45 });
      noise(0.5, 0.2, 500);
    },
    bossWind: function () { tone(160, 0.5, { type: 'sawtooth', vol: 0.06, slide: 320 }); },
    bossFire: function () {
      noise(0.35, 0.22, 900);
      tone(150, 0.3, { type: 'sawtooth', vol: 0.1, slide: 70 });
    },
    bossHit: function () { tone(190, 0.09, { type: 'square', vol: 0.1, slide: 110 }); },
    bossDown: function () {
      [0, 0.18, 0.36, 0.6].forEach(function (d) { tone(90, 0.4, { type: 'sawtooth', vol: 0.12, slide: 40, delay: d }); });
      noise(0.5, 0.3, 800);
    },
    // ── สเตจ 4 Haunted House ──
    // สลับบล็อกม่วง/ส้ม: เสียงกลไก "แกร๊ก" + โน้ตขึ้น
    switchFlip: function () {
      noise(0.05, 0.16, 3200);
      tone(392, 0.09, { type: 'square', vol: 0.08 });
      tone(784, 0.14, { type: 'triangle', vol: 0.2, delay: 0.06 });
    },
    // ฟักทองยิงไฟอ้าปากเตือน
    pumpkinWind: function () { tone(220, 0.45, { type: 'triangle', vol: 0.1, slide: 440 }); },
    // ฟักทองพ่นลูกไฟผี
    pumpkinFire: function () {
      noise(0.2, 0.14, 1600);
      tone(330, 0.25, { type: 'sine', vol: 0.12, slide: 140 });
    },
    // ราชาฟักทอง: หัวเราะ "ฮะ ฮะ ฮะ" ก่อนเรียกฟักทอง
    kingLaugh: function () {
      [0, 0.14, 0.28, 0.42].forEach(function (d, i) { tone(230 - i * 22, 0.11, { type: 'sawtooth', vol: 0.12, slide: 150 - i * 14, delay: d }); });
    },
    // ราชาฟักทองลงกระแทกพื้น
    kingSlam: function () {
      tone(95, 0.35, { type: 'triangle', vol: 0.4, slide: 38 });
      noise(0.3, 0.3, 600);
    },
    // โล่ของราชาฟักทอง: แตก (แก้วร่วง) / กลับมา / กันกระสุน (แก๊ง)
    shieldBreak: function () {
      noise(0.28, 0.24, 6000);
      [1760, 1319, 988, 659].forEach(function (f, i) { tone(f, 0.16, { type: 'triangle', vol: 0.2, delay: i * 0.05 }); });
    },
    shieldUp: function () { tone(294, 0.4, { type: 'sine', vol: 0.18, slide: 880 }); },
    shieldBlock: function () {
      tone(1480, 0.1, { type: 'square', vol: 0.06, slide: 1180 });
      tone(740, 0.14, { type: 'triangle', vol: 0.16 });
    },
    timeup: function () {
      [784, 659, 523].forEach(function (f, i) { tone(f, 0.16, { type: 'triangle', vol: 0.28, delay: i * 0.13 }); });
      tone(392, 0.6, { vol: 0.12, delay: 0.39 });
    }
  };

  // ── ดนตรีประกอบ (โน้ตอยู่ใน js/songs.js) ─────────────────────────
  const midi = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };
  /** ความยาว 1 step (เขบ็ต 1 ชั้น) เป็นวินาที */
  const stepSec = function (song) { return 60 / song.bpm / 2; };

  let songId = 'menu';
  let tempoMul = 1;
  let musicTimer = null;
  let nextTime = 0;
  let stepIdx = 0;
  let trackEl = null; // <audio> ของไฟล์เพลงสเตจ

  /** สร้างเสียงของ step ที่ i ที่เวลา t (ใช้ทั้งตอนเล่นจริงและตอน render ไฟล์) */
  function playStep(song, i, t, step, bus) {
    CQ.songStep(song, i).forEach(function (n) {
      toneAt(t, midi(n.midi), step * n.len, { type: n.type, vol: n.vol, bus: bus, slide: n.slide, hold: n.hold });
    });
  }

  function scheduleMusic() {
    const song = CQ.SONGS[songId];
    const step = stepSec(song) / tempoMul;
    while (nextTime < ac.currentTime + 0.2) {
      playStep(song, stepIdx, nextTime, step, musicBus);
      nextTime += step;
      stepIdx = (stepIdx + 1) % song.steps;
    }
  }

  /** เล่นเพลง loops รอบลง AudioBuffer (ใช้ทำไฟล์ให้ฟังนอกเกม) ความดังก่อนคูณ MUSIC_VOL */
  function renderSong(id, loops) {
    const song = CQ.SONGS[id];
    const step = stepSec(song);
    const total = song.steps * loops;
    const tail = Math.max.apply(null, song.voices.map(function (v) { return v.len; })) * step;
    const rate = 44100;
    const off = new root.OfflineAudioContext(1, Math.ceil((total * step + tail) * rate), rate);
    for (let i = 0; i < total; i++) playStep(song, i % song.steps, i * step, step, off.destination);
    return off.startRendering();
  }

  function syncTrack() {
    if (!trackEl) return;
    trackEl.muted = !musicOn;
    trackEl.volume = TRACK_VOL;
  }

  function startTrack(src) {
    if (!trackEl) {
      trackEl = new root.Audio();
      trackEl.loop = true;
      trackEl.preload = 'auto';
    }
    if (trackEl.getAttribute('src') !== src) trackEl.src = src;
    syncTrack();
    const p = trackEl.play();
    if (p && p.catch) p.catch(function () { /* เบราว์เซอร์บล็อกเล่นอัตโนมัติ ไม่มีเพลงในรอบนี้ */ });
  }

  /**
   * เริ่มเพลง: ระบุ src = เล่นไฟล์เพลง (ต่อจากตำแหน่งเดิมถ้าเพิ่งหยุดชั่วคราว)
   * ไม่ระบุ = เพลงสังเคราะห์ id จาก CQ.SONGS (ค่าเริ่มต้น 'menu') เพลงเดิมเล่นต่อจากเดิม เปลี่ยนเพลงเริ่มจากต้น
   * id ที่ไม่มีจริงจะถูกเมิน เพลงที่เล่นหรือพักอยู่ไม่เปลี่ยน
   */
  function startMusic(src, id) {
    if (src) { startTrack(src); return; }
    id = id || 'menu';
    if (!ac || !Object.prototype.hasOwnProperty.call(CQ.SONGS, id)) return;
    if (id !== songId) {
      songId = id;
      stepIdx = 0;
      // ถ้าเพลงเก่ายังเล่นอยู่ scheduleMusic รอบถัดไปจะต่อเพลงใหม่ตรงจังหวะที่ nextTime พอดี
    }
    if (musicTimer) return;
    nextTime = ac.currentTime + 0.06;
    musicTimer = setInterval(scheduleMusic, 50);
    scheduleMusic();
  }

  /**
   * หยุดเพลง: keepPos = true คือพักไว้ (ใช้ตอนหยุดเกมชั่วคราว)
   * ไม่งั้นไฟล์เพลงและเพลงสังเคราะห์ของสเตจเริ่มจากต้นในรอบหน้า ส่วนเพลงเมนูเล่นต่อจากเดิมเสมอ
   */
  function stopMusic(keepPos) {
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = null;
    if (!keepPos && songId !== 'menu') stepIdx = 0;
    if (trackEl) {
      trackEl.pause();
      if (!keepPos) trackEl.currentTime = 0;
    }
  }

  /** เร่ง/ผ่อนจังหวะเพลง (ใช้ตอนได้ดาว) */
  function setTempo(mul) {
    tempoMul = mul || 1;
  }

  function setSfx(on) {
    sfxOn = on;
    store.set('coinquest.sfx', on ? '1' : '0');
    if (sfxBus) sfxBus.gain.value = on ? SFX_VOL : 0;
  }

  function setMusic(on) {
    musicOn = on;
    store.set('coinquest.music', on ? '1' : '0');
    if (musicBus) musicBus.gain.value = on ? MUSIC_VOL : 0;
    syncTrack();
  }

  CQ.Audio = {
    unlock: unlock,
    sfx: sfx,
    startMusic: startMusic,
    stopMusic: stopMusic,
    setTempo: setTempo,
    renderSong: renderSong,
    setSfx: setSfx,
    setMusic: setMusic,
    get songId() { return songId; },
    get sfxOn() { return sfxOn; },
    get musicOn() { return musicOn; }
  };
})(window);
