# Stage 4 Pumpkin King Art Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** ส่งภาพราชาฟักทองและโล่ที่ทีมเกมนำไปใช้ได้หลังพินอนุมัติสองรอบ

**Architecture:** เก็บต้นฉบับแยกจากชีต จัดเฟรมจากพิกัดที่บันทึกไว้ด้วยสคริปต์เดียว สร้าง preview จาก PNG ที่ส่งจริง

**Tech Stack:** ImageGen, PNG, Python 3 และ Pillow สำหรับจัดเฟรมตาม handoff

**Spec:** [ข้อกำหนดภาพ](../specs/2026-12-24-stage4-boss-codex-handoff.md)

## Global Constraints

- ฐาน 6b881ae สาขา codex/stage4-boss-art ห้ามแก้ js/, css/, index.html หรือภาพเดิม งานเพลงและต่อเกมเป็นของ Claude
- D ในชื่อไฟล์แทน YYYY-MM-DD วันที่สร้างจริง บันทึกชื่อเต็มและ prompt ใน .logs/2026-12-24_pumpkin-king-imagegen.md
- ทุกช่อง 256×256 px ขอบโปร่งอย่างน้อย 4 px ทุกด้าน alpha เฉพาะ 0 หรือ 255 เรียงซ้ายไปขวาจากแถวบน เริ่ม 0

## Review Focus

1. เถาและมงกุฎไม่ชนขอบโล่
2. ผ้าคลุมไม่ทำให้ลำตัวเลื่อนจากศูนย์
3. ท่าลอยและแพ้ไม่เปลี่ยนฐานหรือถูกขยาย
4. ลายโล่อ่านได้เมื่อไม่มีสี
5. รอยแตกไม่บังหน้าและไม่ล้ำช่อง

## 1. Concept

- [x] เทียบภาพอ้างอิงทั้งสี่และ Bobo แล้วสร้าง assets/concepts/2026-12-24_pumpkin-king-concept.png พร้อม log ตรวจสามท่า สองโล่ และขนาดเปรียบเทียบ
- [x] **พินอนุมัติ concept แล้ว ก่อนเริ่มข้อ 2 และ 3**

## 2. ตัวบอส

- [x] สร้าง tools/D_pumpkin-king.py ให้โหมด check boss ตรวจ PNG ที่ขาดหรือผิดขนาดแล้วคืนสถานะไม่เป็นศูนย์ ทดสอบด้วยช่องจำลองที่มี alpha 128 พิกเซลขอบ x=3 และฐานผิดหนึ่งแถว ต้องปฏิเสธทั้งสามกรณี
- [x] เก็บภาพต้นฉบับตามแบบอนุมัติใน assets/concepts/D_pumpkin-king-body-source.png หันขวา ไม่มีโล่ ไฟ คลื่น หรือเงาพื้น
- [x] เพิ่มโหมด build boss สร้าง assets/haunted/D_pumpkin-king.png 1024×1024 ด้วย nearest-neighbor สเกลร่วม กำหนดจุดยึดลำตัวรายช่อง (128,240) รวม air และ dead3 ตรวจท่ายืนเฉพาะลำตัวราว 176×168 และยอดมงกุฎ y≥24
- [x] รัน python3 tools/D_pumpkin-king.py check boss ตรวจ 16 ช่องตามข้อ 4 ของ handoff และจัดภาพเทียบ idle1→2→3→1 ตรวจตำแหน่งหัว มงกุฎ และผ้าคลุม

## 3. โล่

- [x] เพิ่ม check shield ให้ปฏิเสธชีตผิดจำนวนช่องและเศษแตกในขอบ 4 px ทดลองก่อนสร้างชีต
- [x] เก็บ assets/concepts/D_pumpkin-king-shield-source.png แล้วเพิ่ม build shield สร้าง assets/haunted/D_pumpkin-king-shield.png 1024×512 ศูนย์ (128,128) รัศมีราว 120 กลางโปร่ง
- [x] รัน check shield ตรวจแถวม่วงเสี้ยวจันทร์และส้มสี่เหลี่ยม แต่ละแถวปกติ 1–2 โดนยิง แตก ซ้อนกับ idle ทั้งสามเพื่อตรวจหน้าและมงกุฎ เทียบ grayscale กับ switch-blocks

## 4. ตรวจส่ง

- [x] เพิ่มโหมด preview สร้าง assets/haunted/D_pumpkin-king-preview.png จากทุกช่องบนพื้นมืดและสว่าง พร้อมภาพซ้อนทั้งสองสี โล่ grayscale และ Bobo ที่สเกลเกม
- [x] รัน build boss, build shield และ preview สองรอบ เทียบ sha256sum ของ PNG ทั้งสามให้ตรงกัน บันทึกขนาด ผลตรวจ และรายการค้างใน log
- [x] ตรวจ git diff --name-status 6b881ae และ git status --short ให้มีเฉพาะไฟล์ใหม่ที่ตั้งใจส่ง อย่าเพิ่มสำเนาชั่วคราวใน generated_images/
- [x] พินอนุมัติ preview รวมให้เปิด PR แล้ว
