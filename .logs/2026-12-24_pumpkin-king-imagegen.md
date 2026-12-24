# ราชาฟักทอง ชุด 1 · 2026-12-24

สร้างด้วย ImageGen บนฐาน 6b881ae เก็บสำเนา PNG เดิมที่ assets/concepts/2026-12-24_pumpkin-king-concept.png (1536×1024, 1,471,335 ไบต์) จาก generated_images/exec-c15487ed-efdb-44de-b7e7-4812c0ac3e98.png

## ภาพอ้างอิงตามลำดับ
- assets/haunted/2026-11-15_pumpkin-fire.png
- assets/haunted/2026-11-15_pumpkin-hop.png
- assets/haunted/2026-11-15_switch-blocks.png
- assets/haunted/2026-11-15_preview.png
- assets/characters/2026-10-16_bobo-idle-hd.png

## Prompt

Create a single landscape 3:2 original 16-bit pixel art concept model sheet for Coin Quest Haunted House. Flat solid midnight indigo background, no text, labels, logo, watermark, UI, dividers, ground or cast shadows. Exactly six evenly spaced studies, 3 columns by 2 rows. Match the supplied small pumpkin sprites' chunky pixel clusters, deep plum outlines, three-step shading and green leaf feet. No antialiasing. Pumpkin King is a huge round ribbed orange jack-o-lantern, no human body or arms, proud mischievous smug grin, luminous lime green carved eyes and zigzag mouth, curled vine, jaunty tilted golden crown with violet jewel, short dark purple cape with gold piping flaring behind to left. Cute and comic for kids. All poses face RIGHT in three-quarter view. Top row: standing smug, then leaning right with mouth wide open spitting a short green flame, then dizzy with spiral eyes and crown askew. Bottom left: same standing king inside a complete round thin violet ghost barrier with bright yellow crescent moon emblems around rim. Bottom middle: same inside orange barrier with square emblems around rim like supplied switch blocks. Keep faces uncovered, no cropping. Bottom right: scale lineup on same baseline of tiny Bobo (orange ball with white face blue headband tails to left brown shoes like last reference), small ordinary pumpkin, and standing king about 3 times their height. Maintain consistent design throughout.

## ผลตรวจ

ตรวจด้วยตาแล้วมีท่ายืน พ่นไฟ และมึน โล่เสี้ยวจันทร์ม่วงกับโล่สี่เหลี่ยมส้ม และภาพเทียบขนาด ไม่มีข้อความหรือเงาพื้น ไฟเป็นตัวอย่างใน concept เท่านั้น สัดส่วนเทียบ Bobo เป็นค่าประมาณ ตรวจขนาดด้วย identify และ wc -c แล้ว

รอพินอนุมัติภาพ ยังไม่มีชีตสำหรับตรวจ alpha ตำแหน่ง การวนท่า ความชัดใน grayscale หรือการสร้างซ้ำ ยังไม่ได้ทดสอบในเกม

## ชุด 2 และ 3 หลังพินอนุมัติ concept

ImageGen ใช้ 2026-12-24_pumpkin-king-concept.png เป็น reference และเปิด transparent_background ทั้งสองครั้ง เก็บต้นฉบับใน assets/concepts/ ตามรายการนี้

### 2026-12-24_pumpkin-king-body-source.png · 1254×1254 · 1,448,034 ไบต์
generated_images/exec-d60a962f-1d87-47b7-8441-367484ccc563.png

Using the approved top-left Pumpkin King as exact model, create ONE square transparent production pixel sprite sheet, EXACTLY 4 columns by 4 rows, 16 individual sprites in equal square slots, each fully isolated and centered, generous transparent gutters. No text, ground, shadows, effects, stars, projectiles, flame, shields, other characters or grid lines. Chunky hard pixel art, dark outlines, three shade ramps, glowing lime face. Always three-quarter facing RIGHT. Preserve gold crown with purple jewel, green curl, orange round ribbed pumpkin, tiny leaf feet and SHORT dark purple cape tucked CLOSE behind on left, never extending far sideways. Consistent camera scale. Follow this strict sequence left to right:
ROW ONE: 1 proud toothy grin idle, 2 identical idle breathing slightly taller, 3 identical idle breathing slightly lower, 4 asleep eyes closed head lowered.
ROW TWO: 1 inhaling cheeks puffed small pursed lips, 2 brighter glowing green swollen cheeks pursed lips, 3 huge wide open glowing mouth firing WITHOUT any fire or projectile, 4 crouching squashed down before leap.
ROW THREE: 1 airborne feet tucked cape fluttering upwards, 2 landing extremely flattened wide squash eyes shut, 3 stunned spiral eyes crown askew, 4 dazed spiral eyes wobbling crown opposite tilt.
ROW FOUR: 1 hurt wincing grimace flinching, 2 shocked round eyes round mouth, 3 collapsing in half melting sagging defeated with crown slipping down, 4 ONLY a low broken empty orange pumpkin rind with gold crown resting on top. No gore. Keep every frame fully inside its own square.

### 2026-12-24_pumpkin-king-shield-source.png · 1774×887 · 1,014,380 ไบต์
generated_images/exec-94d909e3-5be8-4a0e-9a4a-a24b037796bb.png

From the two bottom shield designs create a standalone transparent pixel art VFX sprite sheet. Wide 2:1 landscape, exactly FOUR columns and TWO rows of equal square slots. Eight perfectly circular identical sized thin magic rings viewed straight on, centers COMPLETELY EMPTY transparent, no pumpkin, no character, no crown, no text, no background, no grid. Strict crisp 16-bit chunky pixels with deep dark outlines and bright pixel highlights. Space evenly with clear margins. Top row violet rings with 8 little bright yellow crescent moon badges attached evenly around each rim. Bottom row orange rings with 8 little golden square badges with tiny angry face like switch blocks attached evenly around each rim. Both rows follow same left-to-right sequence: column 1 normal full circle, column 2 full circle pulsing with small glints, column 3 struck with white-hot jagged cracks along rim, column 4 shattered ring broken into disconnected bright fragments with wide gaps, still circular layout. No blur or haze. Keep all fragments inside their own slots.

## ผลตรวจชุดส่งใน assets/haunted/

รัน python3 tools/2026-12-24_pumpkin-king.py ด้วย Pillow จาก root สองครั้ง SHA-256 ตรงกันทั้งสามไฟล์

- 2026-12-24_pumpkin-king.png 1024×1024 · 809,161 ไบต์ · 16 ช่อง ฐานพิกเซลสุดท้าย y=240 ทุกช่อง กำหนดแกนลำตัวจากภาพต้นฉบับด้วยตา ใช้สเกล 0.89 ปรับเฉพาะความสูง idle ให้ยอดเถาอยู่ y=34,31,37 และเก็บชายผ้าคลุมท่ายืนให้ชิดตัวเพื่อลดส่วนที่ล้ำวงโล่
- 2026-12-24_pumpkin-king-shield.png 1024×512 · 298,387 ไบต์ · 8 ช่อง ขอบนอก 244×244 ศูนย์ (128,128) พื้นที่กลาง 112×112 โปร่งทั้งหมด
- 2026-12-24_pumpkin-king-preview.png 1536×1728 · 1,071,942 ไบต์ · พื้นมืดและสว่าง ซ้อนโล่ grayscale และเทียบ Bobo HD กับ pumpkin-hop ที่ density 2
- ตรวจ 24 ช่อง ขอบใส ≥4 px และ alpha 0/255 ผ่าน ตัวตรวจปฏิเสธตัวอย่าง x=3, alpha 128 และฐาน y=241 สำเร็จ
- ดูภาพเทียบท่ายืนและภาพซ้อนแล้ว หน้าและมงกุฎชัด เท้าและปลายผ้าคลุมด้านล่างอาจเลยขอบวงเล็กน้อย แยกเสี้ยวจันทร์กับสี่เหลี่ยมในภาพขาวดำได้
- git diff 6b881ae ไม่มีการแก้ไฟล์เดิมของเกม ยังไม่ได้ตรวจความลื่นไหลในเกมจริงหรือทดสอบ gameplay พินอนุมัติ preview รวมให้เปิด PR แล้ว
