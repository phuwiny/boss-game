# บอสราชาฟักทองและเพลงสเตจ 4 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** เพิ่มห้องที่ 7 พร้อมบอสราชาฟักทองที่ต้องสลับสีบล็อกเพื่อทำลายโล่ และเพลงสังเคราะห์สองเพลงให้สเตจ 4

**Architecture:** ตรรกะบอสอยู่ใน `js/pumpkin-king.js` เป็นฟังก์ชันล้วนที่ทดสอบใน Node ได้ `js/main.js` เลือกบอสตาม `stage.bossKind` และแปลเหตุการณ์เป็นเสียงกับเอฟเฟกต์ โน้ตเพลงเป็นข้อมูลใน `js/songs.js` ให้ `js/audio.js` เล่น

**Tech Stack:** JavaScript ES5-style IIFE, Canvas 2D, Web Audio API, Node `assert`, Playwright Chromium

**Spec:** `docs/superpowers/specs/2026-12-24-stage4-boss-music-design.md` · ภาพ: `docs/superpowers/specs/2026-12-24-stage4-boss-codex-handoff.md`

## Global Constraints

- ไม่มี build step ไม่มี dependency และต้องเปิดผ่าน `file://` ได้
- ไม่แก้ `js/boss.js`, ผังห้อง 1–6, สเตจ 1–3 และมินิเกม
- ภาพสเตจ 1–3 ตรงกับ commit `9fe65bb` ทุกพิกเซล และเพลงเมนูได้ลำดับโน้ต ความยาว และความดังเดิม
- เป้าหมาย 45 เหรียญทั้งสองโหมด: วางตายตัว 40 และจากบอส 5 ไอเทมคือ heart 3 และ mush 1
- โล่ม่วงใช้ลายพระจันทร์ โล่ส้มใช้ลายสี่เหลี่ยม
- ภาพทุกชิ้นต้องมีภาพสำรองที่วาดด้วยโค้ด
- **ไม่ผูกเพลงกับสเตจจนกว่าพินฟัง WAV และอนุมัติ** (จุดหยุด B)
- ข้อความในเกม comment และเอกสารเป็นภาษาไทย ไฟล์ใหม่ใช้ UTF-8
- ชุดตรวจที่ไม่พึ่งกันให้รันขนาน Playwright แต่ละตัวต้องใช้ port ต่างกัน
- commit เฉพาะ path ของงาน push เฉพาะ `claude/awesome-goldberg-nyf232` และไม่เปิด PR จนกว่าพินสั่ง

## Review Focus

1. **หยุดเกมหรือสลับแท็บระหว่างสู้บอส** — กลับมาแล้วเพลงถูกเพลง บอสไม่กระโดดข้ามเวลา (Task 4, 6, 7)
2. **ผู้เล่นอยู่หลังบอสชิดผนังขวา** — ต้องออกมาได้ ไม่ถูกตรึงจนพลังหมด (Task 1, 4)
3. **สลับสวิตช์รัวหรือสลับตรงเฟรมที่โล่กลับมา** — โล่ไม่ค้าง และสีไม่ผิดจากกติกา (Task 1)
4. **ผู้เล่นตายในช่วงที่บอสกำลังระเบิด** — บอสไม่กลับมา และเหรียญ 5 เหรียญยังออก (Task 4)
5. **ภาพบอสหรือโล่โหลดไม่ได้เพียงไฟล์เดียว** — ใช้ภาพสำรองเฉพาะชิ้นนั้น เกมเล่นต่อได้ (Task 8)

## File Structure

| ไฟล์ | งาน |
|---|---|
| `js/pumpkin-king.js` (สร้าง) | สถานะ โล่ ท่าโจมตี และคลื่น |
| `js/songs.js` (สร้าง) | โน้ต 3 เพลง และ `CQ.songStep` |
| `js/stage-haunted.js` | ห้อง 7 และค่าของสเตจ |
| `js/main.js` | เชื่อมบอส เกิดใหม่ เป้าหมาย สถิติ และเพลง |
| `js/audio.js` | เล่นเพลงจากข้อมูล render WAV และเสียงบอส |
| `js/render-haunted.js`, `js/render.js`, `js/hud.js` | วาดบอส โล่ คลื่น แสง และลายใน HUD |
| `index.html` | โหลดสองไฟล์ใหม่ |
| `tools/check-king.js`, `tools/check-songs.js` (สร้าง) | เทสต์ตรรกะใน Node |
| `tools/2026-12-24_qa-king.cjs` (สร้าง) | เล่นบอสใน browser |
| `tools/2026-12-24_render-songs.cjs` (สร้าง) | ส่งออก WAV |
| `tools/check-level.js`, `tools/check-haunted.js`, `tools/2026-10-22_qa-haunted.cjs` | ปรับให้ตรงกับด่านใหม่ |

---

### Task 1: ตรรกะบอส

**Files:** Create `js/pumpkin-king.js` · Test `tools/check-king.js` (ใช้โครง vm และ `t()` แบบ `tools/check-haunted.js`)

**Interfaces:**
- Consumes: `CQ.World`, `CQ.PHYS`, `lv.sw`, `lv.boss`
- Produces: `CQ.PumpkinKing` ที่มี
  - `KING`: `W 88, H 84, HP 46, HALF 23, SPEED 34, RANGE 6, WAKE 12*T, OPEN 6, STUN 1.5, WIND_FIRE 0.7, WIND_SLAM 0.6, WIND_CALL 0.6, REST 1.8, REST_ANGRY 1.15, FIRE_SPEED 200, FIRE_R 8, FIRE_LIFE 4.5, SPREAD [-0.42,-0.16,0.1], HOP_V 560, WAVE_SPEED 230, WAVE_W 26, WAVE_H 22, WAVE_RANGE 9*T, MINIONS 2`
  - `makeKing(lv) -> k` มี field ที่ใช้ร่วมกับ HUD และการตายของบอสเดิม: `x y w h minX maxX hp hpMax state('sleep'|'fight') face flash dead deadT dropped` และของใหม่ `shield(null|'purple'|'orange') openT stunT act('idle'|'windFire'|'windSlam'|'windCall'|'air') actT count vx vy t`
  - `stepKing(k, ctx, dt, ev)` โดย `ctx = {lv, p, fires, waves, minions}` และ `minions` คือจำนวนฟักทองที่บอสเรียกซึ่งยังไม่ตาย
  - `hitKing(k, lv, dmg, ev)`, `kingBox(k)`, `kingTouchBox(k)`
  - `stepWave(w, lv, dt) -> 'gone'|null`, `waveBox(w)` โดย `w = {x, y, dir, dist, t}` และ `y` คือระดับพื้น
  - event: `wake`, `shieldBreak {color}`, `shieldUp {color}`, `block`, `hit {dmg}`, `angry`, `wind {act}`, `fire`, `slam`, `summon {x, y}`, `down`

**กติกาที่เทสต์ยังไม่บอก:** หนึ่งสเต็ปตรวจโล่ก่อนท่าโจมตี โล่แตกแล้วยกเลิกท่าเตือน ถ้าอยู่กลางอากาศให้ลงพื้นตามปกติแต่ไม่เกิดคลื่น สีที่ใช้เทียบคือ `lv.sw` เสมอ แม้บล็อกบางช่องยัง pending ทิศกระโดดเข้าหาผู้เล่นและหยุดที่ `minX..maxX`

- [ ] **Step 1: เขียนเทสต์ให้ fail** ใช้ด่านจำลองกว้าง 40 ช่อง พื้นแถว 14 และ `X` ที่คอลัมน์ 33

| ชื่อเทสต์ | assertion |
|---|---|
| สร้างบอส | `hp === 46`, `state === 'sleep'`, `shield === null`, `y + h === 14*32`, `maxX - minX === 192`, `lv.w*32 - (maxX + 88) >= 4*32` |
| ตื่นด้วยระยะ | ห่างเกิน `WAKE` ยังหลับ ใกล้กว่าแล้วได้ `wake` และ `shield` ตรงข้าม `lv.sw` ทั้งสองสี |
| ตื่นด้วยกระสุน | `hitKing(k, lv, 5, ev)` ได้ `wake` และ `hp === 46` |
| โล่กันกระสุน | ได้ `block` ไม่มี `hit` และ `hp` ไม่เปลี่ยน |
| โล่แตก | ตั้ง `lv.sw = k.shield` แล้ว step: `shield === null`, `openT === 6`, `stunT === 1.5`, event `shieldBreak` 1 ครั้ง |
| ระหว่างมึน | step 1.4 วินาทีแล้วไม่มี `wind` |
| สลับระหว่างโล่แตก | สลับ `lv.sw` 5 ครั้ง แล้ว `openT` ยังลดตามเวลา |
| โล่กลับมา | ครบ 6 วินาทีได้ `shieldUp` และสีตรงข้าม `lv.sw` ขณะนั้น |
| สลับตรงเฟรมที่โล่กลับ | สลับก่อนและหลัง step เดียวกัน แล้วรันต่อ 1 วินาที: ทุกเฟรมที่มีโล่ต้องมีสีตรงข้าม `lv.sw` หลัง step |
| หยุดที่ครึ่งพลัง | ตั้ง `hp = 25` ขณะโล่แตก แล้วยิง 5: `hp === 23`, มี `angry` 1 ครั้ง และโล่กลับทันที |
| แพ้ | ตั้ง `hp = 3` หลัง `angry` แล้วยิง 5: `hp === 0`, `dead`, มี `down` 1 ครั้ง ยิงซ้ำไม่มี event |
| ไฟผี | `wind` แล้ว 0.7 วินาทีได้ลูกไฟ 3 ลูก `kind === 'ghost'`, `r === 8` |
| ลำดับปกติ | ท่าที่ได้คือ `windFire, windFire, windSlam` วนซ้ำ |
| ลำดับตอนโกรธ | `windFire, windSlam, windCall` วนซ้ำ และเมื่อ `minions === 2` ให้ใช้ `windFire` แทน `windCall` |
| ทุบพื้น | ลงพื้นได้คลื่น 2 ลูก ทิศ -1 และ 1 พร้อม `slam` และบอสอยู่ใน `minX..maxX` |
| โล่แตกกลางอากาศ | บอสลงพื้น และ `waves.length === 0` |
| คลื่น | ไปครบ `9*T` หรือชนบล็อกทึบแล้วคืน `'gone'` |
| ผู้เล่นอยู่หลังบอส | วางผู้เล่นชิดผนังขวา รัน 20 วินาที: มีช่วงที่บอสลอยพ้นหัวผู้เล่น หรือห่างซ้ายอย่างน้อย 3 ช่อง |
| อยู่ในเขต | สุ่มตำแหน่งผู้เล่นและสลับสวิตช์ 60 วินาทีด้วย seed คงที่: `x` อยู่ในเขต และทุกค่าเป็นเลขจำกัด |

- [ ] **Step 2:** `node tools/check-king.js` → FAIL เพราะไม่มี `js/pumpkin-king.js`
- [ ] **Step 3:** เขียน `js/pumpkin-king.js` ตาม Interfaces
- [ ] **Step 4:** `node tools/check-king.js` → ผ่านทั้งหมด
- [ ] **Step 5:** Commit `feat(boss): add pumpkin king rules with color shield`

### Task 2: ห้องที่ 7 และตัวตรวจด่าน

**Files:** Modify `js/stage-haunted.js`, `tools/check-level.js`, `tools/check-haunted.js`

**Interfaces:**
- Produces ค่าใหม่ของสเตจ: `boss: true, bossKind: 'king', bossCoins: 5, recordVer: { normal: 'v3', timed: 'v2' }`
- Produces `bossTargets(lv)` จาก `tools/check-level.js` คืนจุด `tx-8..tx+2`, `ty-1..ty` ให้ Boss Stage และสเตจ 4 ใช้ร่วมกัน

- [ ] **Step 1: เพิ่มเทสต์ใน `tools/check-haunted.js`**
  - สเตจจริงกว้าง 288 ช่อง, 7 ห้อง, เหรียญตายตัว 40, ไอเทม heart 3 และ mush 1, บอสที่ `(248+33, 13)` และห้อง 1–6 ตรงกับ `git show 9fe65bb:js/stage-haunted.js`
  - ใช้ห้อง 7 จริง: Bobo ไปถึง `(248+7, 10)` และ `(248+15, 10)` จากเช็กพอยต์ทั้งสองสี
  - Mew เริ่มจากเช็กพอยต์ห้อง 7 ด้วย `airJumps: true, ledgeFloat: true, bounds: {tx0: 239, tx1: 266}` เก็บเหรียญปลายห้อง 6 ได้ 0 จาก 2
  - เทสต์เดียวกันเมื่อเอาผนังคอลัมน์ 248 ออก ต้องได้ 2 จาก 2 เพื่อพิสูจน์ว่าเทสต์จับทางลัดได้
- [ ] **Step 2:** `node tools/check-haunted.js` → FAIL ที่ความกว้าง 248
- [ ] **Step 3:** เพิ่มห้อง 7 ตามผังใน spec ข้อ 5 พร้อม comment อธิบายแท่นและผนัง
- [ ] **Step 4:** ให้กฎ 1 และกฎ 3 ของห้องบอสรวม `bossTargets(lv)`
- [ ] **Step 5:** รันขนาน แล้วทุกคำสั่งต้องจบด้วย `ผลตรวจ: ผ่าน ✓` หรือ `ผ่านทั้งหมด`
  `check-haunted.js`, `check-level.js haunted bobo`, `check-level.js haunted mew`, `check-level.js haunted aclaire`
- [ ] **Step 6:** Commit `feat(stage4): add pumpkin king arena`

### Task 3: ภาพสำรองของบอส โล่ คลื่น และแสง

**Files:** Modify `js/render-haunted.js`, `js/render.js`, `js/hud.js`, `index.html` · Test Create `tools/2026-12-24_qa-king.cjs`

**Interfaces:**
- Consumes: state จาก Task 1
- Produces: `Renderer.prototype.drawKing(k, time)`, `drawKingShield(k, time)`, `drawWave(w, time)` และ icon `moon`, `square` ใน `js/hud.js`
- Produces QA: `node tools/2026-12-24_qa-king.cjs [visual|fight|music|art]` ใช้ `QA_PORT` ค่าเริ่ม 8021

**การวาด:** บอสหลับ เตือน พ่น ย่อ ลอย มึน โดนยิง โกรธ และตาย ต้องดูต่างกัน ภาพสำรองมีมงกุฎเอียง ผ้าคลุมม่วง และหน้าเรืองเขียว โล่ใช้ลาย `moonMark` และลายสี่เหลี่ยมเดียวกับบล็อก `drawDarkness` เจาะแสงแบบ `pool` ที่บอส (รัศมี `3.8*T`) และที่คลื่น (`1.5*T`) ไม่วาดบัลลังก์ปราสาทในสเตจ 4

- [ ] **Step 1: เขียนเทสต์ `visual` ให้ fail** เปิดสเตจ 4 วาง state ที่จอ 1366×768, 390×844 และ 844×390 แล้วตรวจ:
  - ภาพ 9 สถานะข้างต้นต่างกันทุกคู่
  - โล่ม่วงและส้มยังต่างกันหลังแปลงเป็น grayscale
  - กรอบบอสและคลื่นสว่างกว่าฉากมืดข้างเคียงอย่างน้อย 1.5 เท่า
  - HUD แสดง `moon` เมื่อโล่ม่วง `square` เมื่อโล่ส้ม และ `skull` เมื่อโล่แตก
  - ไม่มี error ใน console
- [ ] **Step 2:** รัน `visual` → FAIL เพราะไม่มี `drawKing`
- [ ] **Step 3:** วาดตาม Interfaces เพิ่ม `js/pumpkin-king.js` หลัง `js/pumpkin.js` ใน `index.html` และให้ `render()` เลือก `drawKing` เมื่อ `g.stage.bossKind === 'king'`
- [ ] **Step 4:** รัน `visual` → PASS แล้วเปิดดู screenshot ทุกขนาดจอ
- [ ] **Step 5:** Commit `feat(render): draw pumpkin king, shield and shockwave`

### Task 4: ต่อบอสเข้าเกม

**Files:** Modify `js/main.js`, `js/audio.js`, `tools/2026-10-22_qa-haunted.cjs` · Test `tools/2026-12-24_qa-king.cjs fight`

**Interfaces:**
- Consumes: Task 1–3
- Produces ใน `js/main.js`: `newBoss(lv)`, `resetBossFight()`, `kingEvent(ev, k, s)` และ `g.waves: []` ฟักทองที่เรียกมี `summoned: true`
- Produces ใน `Sound.sfx`: `kingLaugh`, `kingSlam`, `shieldBreak`, `shieldUp`, `shieldBlock`

**พฤติกรรมที่กำหนด**
- `resetBossFight()` สร้างบอสใหม่ถ้ายังไม่ชนะ และล้าง `fires`, `waves` กับศัตรูที่ `summoned` เรียกจาก `respawn()` และ `returnToCheckpoint()` ของสเตจ 4
- ตอน `down` ล้างสามอย่างนี้เช่นกัน แล้วใช้ `bossDying` เดิมปล่อยเหรียญ
- ฟักทองที่เรียกต้องเกิดในเขตพื้นห้องบอส และห่างผู้เล่นอย่างน้อย 4 ช่อง
- `recordKeys` ใช้ `stage.recordVer` ถ้ามี สเตจอื่นได้ key เดิมทุกตัวอักษร
- `fixedCoinCount` รวม `bossCoins`
- ข้อความ: `ราชาฟักทองตื่นแล้ว! สลับสวิตช์เพื่อทำลายโล่` · กระสุนแรกที่โดนโล่ `โล่กันกระสุนไว้! สลับสีบล็อกให้ตรงกับโล่` · โล่แตก `โล่แตกแล้ว! ยิงเลย` · โกรธ `ราชาฟักทองโกรธแล้ว!` · ชนะ `ปราบราชาฟักทองได้แล้ว!`

- [ ] **Step 1: เขียนเทสต์ `fight` ให้ fail** แยก page ต่อตัวละครและรันพร้อมกัน
  - เมนูแสดง `ชนะบอสและเก็บครบ 45 เหรียญ` และ `g.goal === 45` ทั้งสองโหมด
  - Bobo และ Aclaire ขึ้นแท่นแล้วโหม่งสวิตช์ด้วยคีย์บอร์ดจริงได้ทั้งสองฝั่ง โล่แตก และ `KeyX` ลดพลังบอส
  - Mew โหม่งสวิตช์จากพื้นด้วยกระโดด 2 ชั้นได้
  - คลื่น ลูกไฟ และการชนบอสลดพลังครั้งละ 1 ภายใต้อมตะ 1.5 วินาที ยืนบนแท่นแล้วคลื่นไม่โดน
  - พลาดก่อนชนะ และกดกลับเช็กพอยต์: บอสหลับ พลัง 46 ไม่มี `waves`, `fires` หรือ `summoned` การกดกลับไม่เพิ่ม `deaths`
  - ตายขณะ `boss.dead && !boss.dropped`: เกิดใหม่แล้วบอสไม่กลับมา และเหรียญบอส 5 เหรียญปรากฏ
  - ผู้เล่นเริ่มชิดผนังขวา เดินซ้ายเมื่อมีช่อง แล้วออกมาทางซ้ายได้ก่อนพลังหมด
  - หยุดเกม 3 วินาที: `boss.t` ไม่เพิ่ม
  - เก็บครบแล้วหน้าสรุปผลมี `ปราบบอส` และบันทึกที่ `coinquest.haunted.best.v3.normal.<id>` และ `coinquest.haunted.best.v2.timed.<id>` โดย key `v2`/`v1` เดิมที่ใส่ไว้ก่อนไม่เปลี่ยน
  - เล่นใหม่หลังชนะ: บอสกลับมาหลับพลังเต็ม
- [ ] **Step 2:** รัน `fight` → FAIL ที่ข้อความเมนู
- [ ] **Step 3:** เชื่อมบอสตามที่กำหนด Boss Stage ต้องยังเรียก `CQ.Boss` ทางเดิม
- [ ] **Step 4:** ใน `qa-haunted.cjs` เปลี่ยนเป้าหมายเป็น 45, `QA_BASE` ค่าเริ่มเป็น `9fe65bb` และเพิ่ม `QA_PORT` ค่าเริ่ม 8001 บันทึกผลของ `9fe65bb` ก่อน เพื่อแยก failure ที่มีอยู่เดิม
- [ ] **Step 5:** รันขนานคนละ port: `qa-king fight`, `qa-king visual`, `qa-haunted logic`, `qa-haunted visual`, `qa-haunted motion`, `qa-haunted dark` พร้อม `check-king.js` และ `check-haunted.js` → ผ่านทั้งหมด
- [ ] **Step 6:** รัน `tools/2026-10-14_qa-boss-special.cjs` ตามวิธีใน README → บอสเต่ายังผ่าน
- [ ] **Step 7:** Commit `feat(stage4): connect pumpkin king fight` แล้ว push

> **จุดหยุด A:** ส่ง screenshot และวิธีลองเล่นให้พิน ปรับค่าใน `KING` ตามผล แล้วแก้เทสต์ที่อ้างค่านั้นใน commit เดียวกัน Task 5 และงานภาพของ Codex ทำต่อได้โดยไม่ต้องรอ

### Task 5: ตัวเล่นเพลงและสองเพลงใหม่

**Files:** Create `js/songs.js`, `tools/check-songs.js`, `tools/2026-12-24_render-songs.cjs` · Modify `js/audio.js`, `index.html`

**Interfaces:**
- Produces `CQ.SONGS = { menu, hauntedExplore, hauntedBoss }` แต่ละเพลงมี `{ bpm, steps, voices: [{ type, vol, len, notes }] }` โดย `notes.length === steps`, 8 step ต่อห้อง และ 0 คือเงียบ
- Produces `CQ.songStep(song, i) -> [{ midi, len, type, vol }]`
- Produces `Sound.startMusic(src, songId)` ค่าเริ่มของ `songId` คือ `'menu'` เพลงเดิมที่เล่นอยู่ไม่เริ่มใหม่ เปลี่ยนเพลงแล้วเริ่มที่ step 0
- Produces `Sound.renderSong(id, loops) -> Promise<AudioBuffer>` ใช้ตัวสร้างเสียงเดียวกับในเกม และ getter `Sound.songId`

- [ ] **Step 1: เขียน `tools/check-songs.js` ให้ fail**
  - เพลงเมนู: ครบ 64 step ได้ event ตรงกับสูตรเดิมทุกค่า โดยคัดลอก `MELODY`, `ROOTS` และสูตรจาก `js/audio.js` ที่ `9fe65bb` ไว้เป็นค่าคาดหวังในเทสต์
  - `menu.bpm === 132`, `hauntedExplore.bpm === 84`, `hauntedBoss.bpm === 150`
  - สองเพลงใหม่มีอย่างน้อย 128 step และ 3 voice โน้ตเป็น 0 หรืออยู่ใน 28–96 และไม่มีช่วงเงียบเกิน 8 step
  - ผลรวม `vol` ที่ดังพร้อมกันไม่เกิน 0.6
- [ ] **Step 2:** `node tools/check-songs.js` → FAIL เพราะไม่มี `js/songs.js`
- [ ] **Step 3:** ย้ายโน้ตเมนูเป็นข้อมูล และแต่งสองเพลงใหม่ตามแนวใน spec ข้อ 7 ด้วยทำนองที่แต่งขึ้นเอง
- [ ] **Step 4:** ปรับ `js/audio.js` ตาม Interfaces และโหลด `js/songs.js` ก่อน `js/audio.js`
- [ ] **Step 5:** สคริปต์ render บันทึก WAV 16-bit เพลงละ 2 รอบไปที่ `QA_OUT` และ fail ถ้าไฟล์เงียบ peak เกิน 0.98 หรือรอยต่อของรอบเงียบเกินหนึ่ง step
- [ ] **Step 6:** `check-songs.js` และ `render-songs.cjs` → ผ่าน
- [ ] **Step 7:** Commit `feat(audio): add data-driven songs for stage 4` โดยไม่ commit ไฟล์ WAV

> **จุดหยุด B:** ส่ง WAV ทั้งสองไฟล์ให้พินฟัง แก้จนกว่าจะอนุมัติ ห้ามเริ่ม Task 6 ก่อน

### Task 6: ใช้เพลงในสเตจ 4

**Files:** Modify `js/stage-haunted.js`, `js/main.js` · Test `tools/2026-12-24_qa-king.cjs music`

**Interfaces:**
- Consumes: `Sound.startMusic(src, songId)`, `Sound.songId`
- Produces: ค่าสเตจ `song: 'hauntedExplore', bossSong: 'hauntedBoss'` และ `syncStageMusic()` ใน `js/main.js`

- [ ] **Step 1: เขียนเทสต์ `music` ให้ fail** ตรวจ `Sound.songId`
  - เริ่มด่าน `hauntedExplore` → บอสตื่น `hauntedBoss` → ชนะ `hauntedExplore`
  - พลาดก่อนชนะ และกลับเช็กพอยต์: `hauntedExplore`
  - หยุดระหว่างสู้แล้วเล่นต่อ: ยังเป็น `hauntedBoss` และตำแหน่งเพลงต่อจากเดิม
  - ปิดเพลงแล้วบอสตื่น: ยังเงียบ เปิดกลับมาได้ `hauntedBoss`
  - กลับหน้าแรก: `menu` ส่วนสเตจ 1–3 ยังเล่นไฟล์ mp3 เดิม
  - ในสเตจ 4 ตอนสู้บอส tempo เป็น 1 ส่วน Boss Stage ใช้ค่าเดิม
- [ ] **Step 2:** รัน `music` → FAIL เพราะ `songId` เป็น `menu`
- [ ] **Step 3:** เรียก `syncStageMusic()` ตอนเริ่ม เล่นต่อ บอสตื่น ชนะ เกิดใหม่ และกลับเช็กพอยต์
- [ ] **Step 4:** รันขนาน `qa-king music`, `qa-king fight`, `check-songs.js` → ผ่าน
- [ ] **Step 5:** Commit `feat(stage4): play exploration and boss songs`

### Task 7: ตรวจรวมและเอกสาร

**Files:** Modify `README.md`, `MANUAL.md`, `PLAN.md` · Create `.logs/YYYY-MM-DD_stage4-boss-qa.md`

- [ ] **Step 1:** เพิ่มใน `qa-king fight` การสลับแท็บขณะบอสตื่น: เกมหยุดตามพฤติกรรมเดิม กลับมาแล้ว state และเพลงถูกต้อง
- [ ] **Step 2:** อัปเดต README และ MANUAL: ห้องบอส กติกาโล่ 45 เหรียญ สถิติเริ่มใหม่ เพลง และคำสั่งตรวจใหม่ พร้อมแก้เวลาลอยของ Mew เป็น 4 วินาที และการฟื้นโล่ของ Aclaire เป็น 10 วินาที
- [ ] **Step 3:** รันชุด Node ขนาน: `check-king`, `check-songs`, `check-haunted`, `check-rps`, `check-rain`, `check-memory`, `2026-10-14_check-sprites`, `2026-10-15_check-character-art` และ `check-level` แยกตามสเตจ
- [ ] **Step 4:** รันชุด browser ขนานคนละ port: ทุก phase ของ `qa-king` และ `qa-haunted` ยกเว้น `perf`
- [ ] **Step 5:** รัน `qa-haunted perf` เดี่ยว ๆ โดยเพิ่มฉากห้องบอสที่มีโล่ คลื่น 2 ลูก ลูกไฟ 3 ลูก และฟักทอง 2 ตัว → ผ่านเกณฑ์ p95 ≤ 1.2 เท่าของ Castle
- [ ] **Step 6:** เขียน log ผลจริงและสิ่งที่ยังไม่ได้ตรวจ รวมมือถือจริงและการฟังเสียงบนอุปกรณ์จริง
- [ ] **Step 7:** Commit `docs: record stage 4 boss guide and QA` แล้ว push

### Task 8: ต่อภาพจาก Codex

**เริ่มได้เมื่อ** พินอนุมัติภาพ และไฟล์ตาม handoff ข้อ 4–5 อยู่บน remote ถ้าภาพมาก่อน Task 7 ให้ทำงานนี้ก่อน Task 7

**Files:** Modify `js/render-haunted.js` · Test `tools/2026-12-24_qa-king.cjs art`

**Interfaces:**
- Consumes: ชีตบอส 1024×1024 และชีตโล่ 1024×512 ช่องละ 256 px, `hauntedImage(key)`
- Produces: `HAUNTED_ART.king`, `HAUNTED_ART.kingShield`

- [ ] **Step 1: เขียนเทสต์ `art` ให้ fail**
  - ขนาดไฟล์ตรงตาม handoff, alpha เป็น 0 หรือ 255 และขอบช่องโปร่ง 4 px
  - ทุกสถานะเลือกช่องถูก: idle 0–2, sleep 3, wind 4–5, fire 6, crouch 7, air 8, slam 9, stun 10–11, hit 12, dead 13–15
  - ฐานตัวใน `drawKing` ตรงกับ `k.y + k.h` ทั้งหันซ้ายและขวา
  - ปิดกั้นไฟล์บอสอย่างเดียว แล้วโล่ยังใช้ภาพจริง กลับกันก็เช่นกัน และสู้ต่อได้โดยไม่มี error
- [ ] **Step 2:** รัน `art` → FAIL เพราะไม่มี `HAUNTED_ART.king`
- [ ] **Step 3:** วาดภาพครึ่งขนาดไฟล์ จุดยึด `(128, 240)` ตรงกลางฐานบอส ตอนโกรธใช้สีและออร่าจากโค้ดเดิม
- [ ] **Step 4:** รันขนาน `art`, `visual`, `fight` → ผ่าน แล้วเปิดดู screenshot ทุกขนาดจอ
- [ ] **Step 5:** Commit `feat(art): integrate pumpkin king sprites` แล้ว push

### Task 9: แก้ 4 จุดของบอสตามที่พินสั่ง

ทำหลัง Task 8 เพราะแก้ไฟล์ชุดเดียวกัน และทำก่อน Task 7 ส่วนที่เหลือ เพื่อให้การตรวจรวมใช้ค่าสุดท้าย

**Files:** Modify `js/pumpkin-king.js`, `js/render-haunted.js` · Test `tools/check-king.js`, `tools/2026-12-24_qa-king.cjs`

**Interfaces:**
- Produces: ค่าใน `KING` คือ `WAKE: 5 * T`, `WAVE_RANGE: 13 * T`, `HOP_H: 46` และ `HOP_T: 0.59` โดยสองตัวหลังแทน `HOP_V` และ `DARK_LIGHT.minion: 2 * T`

| จุด | เดิม | ใหม่ | ผลที่วัดจากฟิสิกส์และกล้องจริง |
|---|---|---|---|
| ระยะคลื่น | 9 ช่อง หยุดก่อนถึงแท่นส้ม | 13 ช่อง | ลงพื้นที่ซ้ายสุดของเขต คลื่นถึงขอบซ้ายของแท่นส้มใน 1.81 วินาที จบก่อนลูกไฟถัดไป ซึ่งเร็วที่สุดคือ 1.85 วินาทีตอนโกรธ และไม่ถึงแท่นม่วง |
| ความสูงกระโดด | 82 px ลอย 0.59 วินาที | 46 px ลอย 0.59 วินาที | ทั้งตัวรวมปลายเถา (สูงจากเท้า 98.5 px) พ้นแผนที่ย่อบนจอแนวนอนที่สูงตั้งแต่ 360 px และขอบโล่พ้นที่ 844×390 ส่วนเวลาหลบเท่าเดิม ถ้าลดแรงกระโดดอย่างเดียวบอสจะลงพื้นเร็วขึ้น 0.15 วินาที ทำให้ Bobo ที่ขยับช้าหลบได้ 29 จาก 45 กรณี |
| ระยะตื่น | 12 ช่อง | 5 ช่อง | ขณะ Bobo วิ่งเต็มความเร็ว เห็นตัวบอส 66% บนจอกว้าง 360 px และ 81% บนจอกว้าง 390 px เดิมเห็น 0% ทั้งบนมือถือแนวตั้งและจอคอม 1366×768 |
| แสงรอบฟักทองที่บอสเรียก | ไม่มี | รัศมี 2 ช่อง แรงเท่าฟักทองยิงไฟ | เห็นทั้งตัวเมื่ออยู่นอกวงแสงผู้เล่นและบอส ฟักทองกระโดดในห้อง 1–6 ยังมืดเท่าเดิม |

- [ ] **Step 1: เขียนเทสต์ให้ fail**
  - `check-king` กับด่านจริง: ผู้เล่นอยู่ฝั่งแท่น บอสทุบพื้นแล้วคลื่นผ่านขอบซ้ายของแท่นส้ม ไม่ถึงแท่นม่วง และจบก่อนลูกไฟถัดไปตอนโกรธ
  - `check-king`: กระโดดสูงไม่เกิน 46 px แต่ยังพ้นหัวผู้เล่น และลอย 0.57–0.60 วินาที
  - `qa-king fight`: เดินจากเช็กพอยต์ด้วยปุ่มจริงทั้ง 3 ตัวละคร ตอนบอสตื่นต้องเห็นตัวบอสอย่างน้อยครึ่งตัว ที่ 360×640, 390×844, 844×390 และ 1366×768
  - `qa-king fight`: บอสทุบพื้นจริง ผู้เล่นยืนบนพื้นใต้แท่นส้มโดนคลื่น ยืนบนแท่นส้มไม่โดน แทนการวางคลื่นเองแบบเดิม
  - `qa-king visual`: ที่ 740×360 และ 844×390 จุดสูงสุดของการกระโดดจริง ปลายเถาบนหัวบอสอยู่ต่ำกว่ากรอบแผนที่ย่อ
  - `qa-king visual`: ความมืดถูกเจาะรอบฟักทองที่บอสเรียก และไม่ถูกเจาะรอบฟักทองกระโดดทั่วไป
- [ ] **Step 2:** รัน `check-king`, `qa-king fight`, `qa-king visual` → FAIL เฉพาะข้อใหม่
- [ ] **Step 3:** แก้ค่าคงที่ ให้บอสใช้แรงโน้มถ่วงของตัวเองที่คำนวณจาก `HOP_H` และ `HOP_T` และเพิ่มแสงเฉพาะศัตรูที่มี `summoned`
- [ ] **Step 4:** ปรับเทสต์เดิมที่ปลุกบอสด้วยระยะ โดยไม่ลดเงื่อนไขที่ตรวจ แล้วรันขนาน `check-king`, `check-haunted` และทุก phase ของ `qa-king` → ผ่าน
- [ ] **Step 5:** Commit `fix(stage4): tune king waves, hop, wake range and minion light`

> **จุดหยุด C:** สรุปผลให้พินตัดสินใจเรื่อง PR, merge และ release
