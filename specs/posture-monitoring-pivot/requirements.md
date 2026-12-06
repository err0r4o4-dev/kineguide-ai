# Posture monitoring pivot: requirements

สถานะ: Approved สำหรับ implementation scope ที่ยืนยันเมื่อ 2026-11-19
วันที่: 2026-11-19
ทิศทางที่ผู้ใช้ยืนยัน: Posture Pivot
เอกสารต่อเนื่อง: [Design](design.md), [Tasks](tasks.md)

## เป้าหมายและขอบเขต

ปรับ KineGuide AI ให้เน้นการติดตามการใช้งานในโหมดนั่ง พร้อม feedback เทียบกับ baseline ส่วนบุคคลและสรุป session สำหรับผู้ใช้ที่ทำงาน เรียน หรือเล่นเกมหน้าจอ โครงการเป็นต้นแบบสำหรับทีมมหาวิทยาลัยสองคน

ผู้ใช้อนุมัติให้ดำเนินงาน monitoring ตามสเปกนี้แล้ว การอนุมัติไม่รวมการลบ legacy/data, รัน migration, ส่งข้อมูลให้ provider หรือ deploy; การเปลี่ยน public contract นอกขอบเขตเดิมยังต้องยืนยันผลต่อ compatibility

รวมในขอบเขต: seated setup, camera lifecycle, local pose processing, calibration, deterministic feedback, reminders, summary, history/analytics และการทยอยย้าย legacy ที่เกี่ยวข้อง

ไม่รวม: การตรวจจับนั่ง/ยืนอัตโนมัติ, diagnosis, treatment/exercise prescription, การเพิ่ม provider, การเก็บ baseline ระยะยาว, การบันทึกภาพ/landmark streams และ production deployment

## หลักฐานตั้งต้น

- [SF1 flow](../../docs/seated-monitoring-flow.md) อธิบาย seated mode แบบผู้ใช้ยืนยันเอง และแยก session duration ออกจาก sitting time
- [Calibration specification](../../docs/seated-metrics-and-calibration-specification.md) ระบุพิกัด ตัวชี้วัด และ `seated-baseline-v1`
- [Monitor hook](../../apps/web/src/features/pose/usePostureMonitor.ts) มี calibration และ accumulator แล้ว จึงต้องตรวจและปรับของเดิม ไม่สร้างใหม่จากศูนย์
- [Public contract](../../packages/contracts/openapi/kineguide-api.yaml) มี posture summary และ legacy activity fields อยู่ร่วมกัน
- [Privacy policy](../../docs/privacy-and-security.md) อธิบาย in-memory baseline, aggregate storage, consent และข้อจำกัด retention

หลักฐานข้างต้นเป็น source inspection ไม่ใช่ผลทดสอบ runtime และข้อความในเอกสารเดิมที่ขัดกันต้องได้รับการ reconcile ก่อน implementation

## Requirements และ acceptance criteria

### R01: เริ่ม session ด้วยเจตนาและ consent ที่ชัดเจน

- เมื่อยังไม่ login หรือ consent ไม่ครบ ระบบต้องพาไปยังขั้นตอนที่จำเป็นก่อนเข้าถึง monitoring
- เมื่อยังไม่ยืนยัน seated mode ปุ่มเริ่ม session ต้องไม่ทำงาน
- การยืนยัน seated mode เป็นเจตนาของผู้ใช้ ไม่ใช่ผลตรวจจับท่านั่ง และไม่เพิ่มการจัดเก็บข้อมูลใหม่
- หน้า setup ต้องอธิบายวัตถุประสงค์ของกล้อง การขอ permission เกิดหลังผู้ใช้กด Start Camera ใน live เท่านั้น

### R02: กล้องและ pose processing อยู่ใน browser

- เมื่อปฏิเสธ permission, ไม่รองรับกล้อง, อุปกรณ์ขัดข้อง หรือโหลดโมเดลไม่ได้ ต้องมีสถานะและทางลองใหม่ที่เข้าถึงได้
- เมื่อ pause, ออกจากหน้า, unmount หรือเกิด failure ต้องปล่อย tracks และทรัพยากรที่เกี่ยวข้องตาม lifecycle ที่ออกแบบไว้
- ภาพ วิดีโอ และ landmark coordinates ต้องไม่อยู่ใน API payload, log, browser persistent storage หรือ Git
- ข้อมูลจากหลายคน, landmarks ไม่ครบ, confidence ต่ำ และ frame เก่าต้องไม่ให้ผลประเมินที่มั่นใจ

### R03: Calibration เป็น baseline ส่วนบุคคลของ session

- ใช้หลาย samples ที่ผ่าน quality checks พร้อม framing mode และ method version ที่ตรวจสอบย้อนกลับได้
- เก็บ baseline ในหน่วยความจำของ session เท่านั้น ค่า sample count และ tolerances เดิมเป็น engineering parameters ไม่ใช่ค่าทางการแพทย์
- เมื่อเริ่ม recalibration ต้องยกเลิก baseline ที่ใช้ประเมินและหยุดสะสมผลใหม่จนกว่าจะสำเร็จ
- หาก recalibration ล้มเหลว ต้องไม่กลับไปสะสมผลด้วย baseline เก่า แต่ต้องรักษายอดที่สะสมไว้ก่อนหน้า
- ห้ามรวมผล `upper_body` และ `full_torso` ใน summary เดียว หากโหมดเปลี่ยนต้องใช้ failure/recovery ที่ชัดเจน

### R04: Feedback และเวลาต้องอธิบายได้

- ใช้ deterministic engine พร้อม confidence checks, debounce/hysteresis และ frame-gap handling ที่มี regression tests
- ผลที่แสดงต้องแยก `good_alignment`, `needs_adjustment`, `low_confidence`, `unable_to_assess` และ technical failure/recalibration ตามเหตุจริง
- `good_alignment` หมายถึงอยู่ใน tolerance เทียบ baseline ไม่ใช่ท่าที่ปลอดภัยหรือถูกต้องทางคลินิก
- แยก elapsed session duration, assessed, unassessed และ unobserved time พร้อม denominator ที่ระบุได้ ไม่เรียกเวลาเหล่านี้ว่า validated sitting time
- Pause, tab visibility และ background opt-in ต้องมีพฤติกรรมชัดเจน; frame ที่หายไปต้องไม่ถูกแต่งเติมเป็นเวลาประเมินสำเร็จ
- Reminder settings อยู่ในการควบคุมของผู้ใช้; การกดรับทราบเตือนพักไม่ใช่หลักฐานว่าผู้ใช้พักจริง

### R05: Summary, history และ analytics ใช้ข้อมูลที่บันทึกจริง

- เมื่อ finish สำเร็จ summary และ history ต้องแสดงข้อมูลจาก session ที่บันทึกแล้ว
- หากบันทึกไม่สำเร็จ ต้องไม่แสดงว่าบันทึกสำเร็จ และต้อง retry ด้วย payload เดิมโดยไม่เพิ่มเวลา/จำนวนแจ้งเตือนซ้ำ
- บันทึกเฉพาะข้อมูลที่มีวัตถุประสงค์และ consent ครบ เช่น duration, aggregate posture durations, alert/break counts, framing และ method version
- ถ้าไม่ calibrated ต้องแสดง summary ที่ไม่มี posture assessment ตามจริง โดยไม่แทนค่าที่ไม่ทราบด้วยศูนย์
- ทดสอบ missing/invalid summary, zero duration, empty history, loading, failure และ retry

### R06: รักษา API boundary และการเป็นเจ้าของข้อมูล

- Browser เรียกเฉพาะ Go API; Go เท่านั้นเข้าถึง PostgreSQL; Python เป็น internal stateless service
- การเปลี่ยน contract ต้องอัปเดต OpenAPI, Go, typed web client, examples และ tests ให้ตรงกัน
- Session และข้อมูลส่วนตัวต้องตรวจ owner ที่ Go; test unauthenticated, expired, invalid, deleted และ cross-user access
- รักษา auth/consent/account deletion เดิม; ไม่เพิ่มการเก็บข้อมูล เปลี่ยน retention หรือส่งข้อมูลไป AI โดยอาศัยเอกสารนี้เป็น consent
- การเปลี่ยน security/privacy boundary ต้องมี independent review ที่ได้รับอนุญาตก่อนถือว่าพร้อมใช้งาน

### R07: ย้าย legacy แบบรักษาข้อมูลและ compatibility

- จัด inventory ของ assessment, health profile, exercises/activities, activity plan, educational clinical flow และ references ใน UI/API/DB/tests/docs
- แยกข้อความห้าม diagnosis ออกจาก feature legacy; ห้ามลบ safety notice เพียงเพราะมีคำว่า clinical หรือ exercise
- ต้องตรวจ consumer และผลต่อข้อมูลก่อนเสนอ deprecation/removal; ไม่แก้ migration ที่ใช้แล้ว
- ชื่อ `exercise_sessions` และ compatibility fields ยังไม่ใช่เหตุผลเพียงพอให้ rename/drop ทันที
- เก็บ auth, consent, account lifecycle, posture sessions และ history/analytics; AI chat เดิมยังคงไว้โดยไม่ขยายบทบาทจนกว่าจะมีคำตัดสินแยก

### R08: UX, ภาษา และการยืนยันผล

- ภาษาไทยเป็นค่าเริ่มต้นและมี English copy คู่กัน ใช้ semantics, keyboard/focus, reduced motion และ touch targets ตาม design system เดิม
- ตรวจ flow ที่ 320, 768, 1024, 1440 CSS px พร้อม zoom, long content และ loading/empty/error/recovery states
- ข้ออ้างทางการแพทย์หรือ thresholds ใหม่ต้องมีแหล่งอ้างอิงและผู้เชี่ยวชาญอนุมัติ ห้ามสร้างขึ้นจาก LLM
- ทำ traceability จาก R01-R08 ไปยัง design, task และผลตรวจจริง; ห้ามปิด task ด้วย historical evidence ที่ไม่ตรง current source

คำเตือนภาษาไทย: ระบบเป็นต้นแบบเพื่อการตระหนักรู้ ไม่วินิจฉัยโรค ไม่สั่งการรักษาหรือท่าออกกำลังกาย และไม่ทดแทนบุคลากรทางการแพทย์

English notice: This awareness prototype does not diagnose conditions, prescribe treatment or exercises, or replace a qualified healthcare professional.

## เงื่อนไขก่อนปิดงาน pivot

Requirements ที่อนุมัติต้องมีผลตรวจ current scope ครบตาม [tasks](tasks.md) เอกสารและ contract ต้องตรงกับ implementation งานที่รอ decision, test หรือ required review ต้องคงสถานะ pending/blocked ห้ามอ้าง production readiness จากการสร้างสเปก
