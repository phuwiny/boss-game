# เหรียญลับสเตจ 1 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** เพิ่มเหรียญลับ 2 จุด จุดละ 5 เหรียญในสเตจ 1 พร้อมตัวนับ `0/10` โดยไม่แตะเงื่อนไขจบด่าน

**Architecture:** แผนที่ด่านมีสัญลักษณ์ใหม่ 3 ตัว ตรรกะเหรียญลับแยกอยู่ใน `js/secrets.js` (ไม่ยุ่งกับ DOM) และเก็บสถานะใน `g.secrets` แยกจาก `g.coins`; `main.js`, `render.js`, `hud.js` แค่เรียกใช้

**Tech Stack:** JavaScript ไม่มี dependency, Canvas 2D, Node.js สำหรับตัวตรวจ, Playwright สำหรับตรวจในเบราว์เซอร์

**Spec:** `docs/superpowers/specs/2026-12-25-stage1-secret-coins-design.md`

## Global Constraints

- ตัวนับรวม `0/10`; สเตจ 2–4 ไม่แสดง
- ไม่รวมใน `00/40` / `00/80` ไม่มีผลกับการจบด่าน สถิติ หรือข้อความความคืบหน้า
- ตำแหน่งเหรียญและไอเทมรายวันเหมือนเดิม (sha256 ของ pool + 366 วัน × 2 โหมด × 3 ตัวละคร = `3c0484bb…05d17`)
- มินิแมพไม่แสดงเหรียญลับและเมฆ

## Review Focus

- เก็บเหรียญทองเหรียญสุดท้ายพร้อมเหรียญลับในเฟรมเดียวกัน → เหรียญลับต้องนับก่อนด่านจบ (Task 2)
- Mew กระโดดกลางอากาศขึ้นเมฆที่ยังซ่อนอยู่ → เมฆต้องปรากฏทันทีที่เหยียบ (Task 1)
- พลาดหลังเก็บแล้ว / เริ่มใหม่ → คงอยู่ / กลับเป็น 0 (Task 2)
- ยืนที่ชั้นรองของหอคอยหรือบนพื้น → เมฆต้องยังไม่ปรากฏ (Task 1)
- จอเตี้ยหรือแคบ → แถบตัวนับและหน้าสรุปไม่ล้นจอ (Task 3)

### Task 1: แผนที่ ฟิสิกส์ และตรรกะ

**Files:** Create `js/secrets.js`, `tools/check-secret.js`; Modify `js/level.js`, `js/world.js`, `index.html`

**Interfaces (Produces):**
- `CQ.TILE.CLOUD = 9`; สัญลักษณ์ `%` เมฆ, `*` เหรียญลับบนเมฆ, `?` เหรียญลับล่องหน
- `lv.secrets: {tx, ty, x, y, zone: 'sky'|'pit'}[]`, `lv.clouds: {tx0, tx1, ty}[]`
- `CQ.Secrets.make(lv) -> null | { coins, clouds, collected, total, skyFound, skyVis, bumpT }`
- `CQ.Secrets.step(s, p, dt) -> { found: boolean, picked: {coin, zoneDone, zoneTotal}[] }`

- [ ] เขียน `tools/check-secret.js` ครอบคลุมตำแหน่ง, hash รายวัน, การปรากฏ, การเก็บ → รันแล้วต้องไม่ผ่าน
- [ ] ทำให้ผ่าน: `node tools/check-secret.js`
- [ ] Commit

### Task 2: เชื่อมเข้าเกม

**Files:** Modify `js/main.js`, `js/render.js`, `js/hud.js`, `js/audio.js`, `index.html`

**Interfaces:** Consumes `CQ.Secrets`; Produces `g.secrets`, `Renderer.drawSecrets(g, time)`, HUD แถบเหรียญลับที่ `L.powersY`, `#win-secret`

- [ ] เรียก `Secrets.step` ก่อนวนเก็บเหรียญทอง
- [ ] ข้อความ `เหรียญลับในหลุมครบ 5/5!` / `เหรียญลับบนฟ้าครบ 5/5!` และหน้าสรุป `เหรียญลับ 3/10`
- [ ] Commit

### Task 3: ตรวจทั้งด่านและเอกสาร

**Files:** Create `tools/2026-12-25_qa-secret.cjs`; Modify `tools/check-level.js`, `MANUAL.md`, `README.md`

- [ ] `check-level.js` เพิ่ม `lv.secrets` เป็นเป้าหมาย แล้วรัน `grassland` แยกตัวละครพร้อมกัน → `ผลตรวจ: ผ่าน ✓` ทั้ง 3
- [ ] Browser QA ในเกมจริงที่ 1366x768, 844x390, 390x844, 640x360
- [ ] อัปเดตคู่มือโดยไม่บอกตำแหน่งตรง ๆ
- [ ] Commit และ push
