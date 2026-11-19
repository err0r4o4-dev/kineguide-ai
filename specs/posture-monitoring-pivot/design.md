# Posture monitoring pivot: design

สถานะ: Approved เฉพาะ monitoring/contract scope; legacy removal และ migration ยังไม่รวม
วันที่: 2026-11-19
เอกสารต้นทาง: [Requirements](requirements.md)
แผนงาน: [Tasks](tasks.md)

## D01: แนวทางและสถาปัตยกรรม

ใช้ flow และ test seams ที่มีอยู่เป็นฐาน ไม่สร้าง posture pipeline, API client หรือฐานข้อมูลอีกชุด เป้าหมายคือทำให้ seated monitoring เป็น flow หลัก โดยแยกการทยอยเลิกใช้ legacy ออกจากการทำ monitoring ให้ถูกต้อง

```text
Browser / React PWA
  camera -> local pose -> quality checks -> calibration -> deterministic feedback
                                                    -> aggregate session totals
  REST/JSON -> Go API -> PostgreSQL
                     -> internal Python AI -> optional LLM adapter
```

Python ไม่เข้าถึง primary database ไม่รับ raw media และไม่จัดประเภท posture หลัก การ pivot ไม่เพิ่มการเรียก LLM หรือขยายข้อมูลที่ส่งให้ provider

หลักฐาน: [service boundaries](../../docs/architecture/service-boundaries.md), [public OpenAPI](../../packages/contracts/openapi/kineguide-api.yaml) และ [monitor hook](../../apps/web/src/features/pose/usePostureMonitor.ts) การอ่าน source ยืนยันโครงสร้างได้ แต่ยังไม่ยืนยัน runtime acceptance

## D02: เส้นทางผู้ใช้และ lifecycle

ลำดับอ้างอิงจาก [seated flow](../../docs/seated-monitoring-flow.md):

1. Login และ consent ตามกติกาเดิม ก่อนเข้าหน้า setup ที่ `/app/monitor`
2. อธิบายกล้องและข้อจำกัด ให้ผู้ใช้ยืนยันเจตนา seated mode แล้วสร้าง session ผ่าน Go API
3. เมื่อสร้างสำเร็จ ไป `/app/sessions/:id/live`; ยังไม่ขอ camera permission อัตโนมัติ
4. ผู้ใช้กด Start Camera จึงขอ permission และเริ่ม local pose processing
5. ตรวจ framing/quality และทำ calibration หลาย samples ในหน้า live ก่อนให้ feedback เทียบ baseline
6. ผู้ใช้ pause/resume, recalibrate, จัดการ reminder หรือ finish ได้ โดยทุกสถานะต้องมีทาง recovery
7. Finish หยุดนาฬิกาและกล้อง ตรึง aggregate payload แล้วบันทึก; เปิด summary หลังบันทึกสำเร็จเท่านั้น
8. Summary/history/analytics อ่านข้อมูลที่บันทึกผ่าน API ไม่ใช้ผลจากกล้องที่ยังไม่บันทึกแทนผลสำเร็จ

`CalibrationPage.tsx` ปัจจุบันเป็น redirect ไม่ใช่ขั้นตอนบังคับระหว่าง setup กับ live การเปิด session เป็นการเริ่มใช้งานตามเจตนา ไม่ใช่หลักฐานว่าผู้ใช้นั่งจริง

แยกสถานะ session (`active`, `completed`, `stopped`) ออกจากสถานะ camera, calibration และ feedback ห้ามเปลี่ยน failure ของกล้องเป็น session สำเร็จหรือ posture ปกติ

ข้อกำหนด lifecycle: เมื่อ pause, finish, leave, unmount หรือ fatal failure ให้ยุติ pipeline และปล่อยทรัพยากรตาม owner; resume ต้องเริ่มกล้องอย่างชัดเจนและตรวจความเหมาะสมของ baseline ใหม่ ไม่สะสมช่วงที่ไม่มี frames ต้องตรวจ implementation เดิมและ regression ก่อนถือว่าข้อนี้ผ่าน

## D03: Calibration และ feedback

ใช้ [seatedCalibration.ts](../../apps/web/src/features/pose/seatedCalibration.ts), [seatedMetrics.ts](../../apps/web/src/features/pose/seatedMetrics.ts), [postureFeedbackEngine.ts](../../apps/web/src/features/pose/postureFeedbackEngine.ts) และ hook เดิม โดยรักษาพิกัด/หน่วย/ข้อจำกัด mirroring ตาม [metric specification](../../docs/seated-metrics-and-calibration-specification.md)

- ค่าที่พบใน source คือ `CALIBRATION_SAMPLE_TARGET = 30` และ `METHOD_VERSION = 'seated-baseline-v1'` เป็น engineering configuration ไม่ใช่ clinical threshold; การเปลี่ยนค่าต้องมีเหตุผลและ boundary tests
- Baseline อยู่ใน session memory เท่านั้น เก็บ framing mode และข้อมูล setup ที่จำเป็นต่อการตีความไว้ร่วมกับ baseline ไม่เพิ่ม browser persistence
- รับเฉพาะ samples ที่ quality ผ่าน; ข้อมูลไม่ครบ หลายคน confidence ต่ำ หรือ stale frames ต้องไม่สร้าง baseline ที่มั่นใจ
- เริ่ม recalibration แล้ว invalidate baseline สำหรับผลใหม่ทันที เก็บยอดสะสมเดิม แต่หาก calibration ล้มเหลวห้ามกลับไปใช้ baseline เก่าเงียบ ๆ
- ไม่รวม `upper_body` กับ `full_torso` ใน summary เดียว เมื่อเปลี่ยนโหมด ให้หยุดสะสมและเสนอเริ่ม session ใหม่แทนการผสมข้อมูล
- ใช้ debounce/hysteresis และ disconnect rules เดิมที่มี tests; ไม่เพิ่มตัวเลขเกณฑ์ใหม่ในเอกสารนี้

ผลผู้ใช้หลักคือ `good_alignment`, `needs_adjustment`, `low_confidence`, `unable_to_assess` ส่วน `not_visible`, framing failure และ recalibration เป็นเหตุทางเทคนิคที่ UI ต้องอธิบาย ไม่ลดทุกกรณีเป็นคำแนะนำให้ปรับท่า

`good_alignment` แปลว่าใกล้ baseline ภายใน tolerance เท่านั้น ไม่แปลว่าปลอดภัย ถูกต้องทางคลินิก หรือไม่มีความเสี่ยงจากการใช้งานนาน

## D04: เวลา ความครอบคลุม และการบันทึก

ใช้ [sessionClock.ts](../../apps/web/src/features/monitor/sessionClock.ts), [postureSessionAccumulator.ts](../../apps/web/src/features/pose/postureSessionAccumulator.ts) และ [sessionCoverage.ts](../../apps/web/src/features/pose/sessionCoverage.ts) เป็น owner คนละเรื่อง:

| ข้อมูล                                 | ความหมายและกติกา                                                                    |
| -------------------------------------- | ----------------------------------------------------------------------------------- |
| `elapsed_seconds` / `duration_seconds` | เวลา session ตาม clock policy เดิม ไม่ใช่ validated sitting time                    |
| `good_alignment_seconds`               | เวลาที่สังเกตและให้ผลเทียบ baseline ว่าอยู่ใน tolerance                             |
| `needs_adjustment_seconds`             | เวลาที่สังเกตและให้ผลว่าเกิน tolerance                                              |
| `unassessed_seconds`                   | ช่วงที่มีการสังเกตแต่ประเมิน posture ไม่ได้ เช่น quality ไม่พอ                      |
| unobserved                             | ส่วนต่างของ elapsed กับ observed totals; รวม frame gaps และเศษจากการปัดลงเป็นวินาที |
| `alert_count`                          | จำนวน alert events ตาม deterministic engine                                         |
| `break_count`                          | จำนวนครั้งรับทราบ reminder ไม่ใช่จำนวนพักที่ตรวจยืนยัน                              |

ค่าที่บันทึกต้องเป็นจำนวนเต็มไม่ติดลบและอยู่ในขอบเขต contract; `assessed = good + needs_adjustment` และ `observed = assessed + unassessed` ต้องไม่เกิน elapsed ถ้าข้อมูลผิดต้องแสดง invalid/unavailable ไม่ clamp หรือแต่งค่าจนดูถูกต้อง

หากแสดงสัดส่วน alignment ใช้ assessed time เป็น denominator และแสดง coverage เทียบ elapsed แยกกัน เมื่อ denominator เป็นศูนย์ให้ unavailable ไม่ใช้ศูนย์เปอร์เซ็นต์แทนไม่มีข้อมูล Pause และช่วง tab hidden ต้องแยกจาก background opt-in; opt-in ไม่รับประกันว่า browser จะให้ inference ทำงานต่อเนื่อง

Finish ใช้ payload snapshot เดิมระหว่าง retry ตาม seam ของ `finishPayloadRef` ใน [LiveSessionPage.tsx](../../apps/web/src/routes/LiveSessionPage.tsx) ต้องทดสอบ timeout หลัง server บันทึกแล้วและ concurrent finish ด้วย; client snapshot อย่างเดียวไม่ได้พิสูจน์ server idempotency

ไม่มี calibration ให้ส่ง/แสดง `posture_summary: null` ตาม contract; อย่าแปลง missing assessment เป็นค่าศูนย์ การ reload หรือปิดแท็บทำให้ memory baseline/snapshot หายได้ จึงไม่สัญญา durable retry หรือคืน active monitoring ข้าม reload โดยไม่มีการออกแบบเพิ่ม

## D05: Contract, persistence และ privacy

ใช้ [product client](../../apps/web/src/services/product.ts), [Go product model](../../services/api-go/internal/product/model.go) และ public OpenAPI เป็นขอบเขตที่ต้องสอดคล้องกัน ปัจจุบัน summary อยู่ร่วมกับ session และ legacy fields ไม่กำหนดตาราง `PostureSummary` ใหม่หรือ rename `exercise_sessions` โดยไม่มีเหตุผลจาก inventory

| ข้อมูล                       | ประมวลผล/จัดเก็บ                             | ข้อจำกัด                                                         |
| ---------------------------- | -------------------------------------------- | ---------------------------------------------------------------- |
| Raw camera/frames/landmarks  | Browser memory ระหว่างใช้งาน                 | ไม่ส่ง API/provider ไม่บันทึก log หรือ persistent storage        |
| Baseline และ quality samples | Session memory                               | ยกเลิกเมื่อออกจาก lifecycle; ไม่คืนจาก cache                     |
| Aggregate session summary    | Go ตรวจ input/owner แล้วจัดเก็บใน PostgreSQL | ใช้ consent เดิมที่ตรง purpose และ contract ที่อนุมัติเท่านั้น   |
| Auth, consent, account data  | ระบบเดิม                                     | ไม่เปลี่ยนสิทธิ์ retention/deletion หรือ expose ข้อมูลข้ามผู้ใช้ |
| AI chat                      | เส้นทางเดิมที่มี consent แยก                 | คงไว้ ไม่เพิ่ม posture payload หรือ provider calls จาก pivot นี้ |

Go ต้องตรวจ ownership ทุก read/write พร้อม rejection ของ unauthenticated, expired, invalid, deleted และ cross-user access ไม่มี primary DB credentials ใน Python และไม่มี server secrets ใน frontend

ใช้ [privacy documentation](../../docs/privacy-and-security.md) เป็นข้อจำกัด ไม่ถือว่าเป้าหมาย retention 365 วันพิสูจน์ว่ามี scheduled enforcement, export หรือ backup expiry ครบแล้ว ไม่ขยาย scope ไปซ่อมระบบเหล่านี้โดยไม่มี requirements ที่อนุมัติ

หากจำเป็นต้องเปลี่ยน contract ให้อัปเดต OpenAPI, embedded Go snapshot, handler/model/repository, typed client, examples และ tests ใน slice เดียว ไม่เปลี่ยน nullability หรือความหมายของ metric โดยอาศัยชื่อใหม่เพียงอย่างเดียว

## D06: การทยอยย้าย legacy และ recovery

1. จัดรายการ UI/routes, API consumers, DB relations, tests และ docs ของ assessments, health profile, exercises/activities, activity plan และ educational clinical flow
2. แยกสิ่งที่จะคงไว้/เปลี่ยนข้อความ/ซ่อน entry point/deprecate/remove พร้อมเหตุผล consumer compatibility และเจ้าของข้อมูล ห้ามใช้ keyword search เป็นเกณฑ์ลบ
3. อนุมัติ exact removal และ compatibility period ก่อนแก้พฤติกรรม public; รักษา auth/consent/account deletion, session/history และ medical disclaimers
4. ถ้าจำเป็นต้องย้าย schema ให้ใช้ migration ใหม่แบบ expand ก่อนย้าย consumers แล้วจึง contract หลังตรวจข้อมูล ไม่แก้ applied migration; ห้ามรันกับฐานข้อมูลที่ยังไม่ระบุ ownership/backup/target
5. การ rollback application ต้องยังอ่านข้อมูลเดิมได้ระหว่าง compatibility window; ทดสอบ recovery กับฐาน synthetic ที่ได้รับอนุญาต ก่อนเสนอเปลี่ยนข้อมูลจริง

การย้อน code ไม่คืนข้อมูลที่ถูก drop หากต้อง contract แบบสูญเสียข้อมูล ต้องระบุ backup restore หรือ forward recovery ที่ทดสอบแล้ว และขออนุญาตแยก ไม่มีการลบ/rename ตารางตามแผนนี้โดยอัตโนมัติ

## D07: UX และ ownership

รักษา design system เดิม ไทยเป็นค่าเริ่มต้นพร้อม English copy มี camera-purpose disclosure, keyboard/focus, reduced motion และ loading/empty/denied/unsupported/degraded/offline/error/retry states ตรวจ 320, 768, 1024, 1440 CSS px, zoom และข้อความยาว; source inspection ไม่แทน visual verification

ความรับผิดชอบแบ่งเป็น web journey/local engines, Go/contract/persistence และ legacy compatibility แต่ยังไม่ dispatch specialists การ implement ภายหลังต้องกำหนด write scope ไม่ซ้อนกันและขอ delegation authorization ก่อน Independent review ของ auth/privacy/data-integrity/migration changes ยังเป็น gate บังคับ

## D08: Decisions และ traceability

| Decision                               | สถานะและผลต่อ implementation                                                            |
| -------------------------------------- | --------------------------------------------------------------------------------------- |
| DEC01: รายการ legacy ที่เลิกใช้จริง    | Keep auth/consent/account lifecycle, sessions/history/analytics และ AI chat; deprecate/remove ยังไม่อนุมัติ |
| DEC02: ต้องเปลี่ยน API/schema หรือไม่  | รอ consumer/data inventory และ review; default คือใช้ contract/schema เดิม              |
| DEC03: เป้าหมาย migration และ recovery | ต้องยืนยันเฉพาะเมื่อจำเป็นต้องย้ายข้อมูล; ยังไม่อนุญาต DB execution                     |
| DEC04: บทบาท AI chat ในอนาคต           | ปัจจุบันคงเดิม; การลบหรือขยายใช้ requirements แยก                                       |

ไม่มี clinical threshold ใหม่ที่อนุมัติ หากขยายไปสู่ clinical claim ต้องมี source และ qualified review ก่อน ไม่ใช้การยืนยัน design ทั่วไปแทน

| Requirement | Design             | Tasks              |
| ----------- | ------------------ | ------------------ |
| R01         | D02, D07           | T01, T03, T08      |
| R02         | D01, D02, D03, D05 | T01, T03, T04, T08 |
| R03         | D03                | T04, T08           |
| R04         | D03, D04           | T04, T05, T08      |
| R05         | D04, D05           | T02, T05, T06, T08 |
| R06         | D01, D05           | T02, T06, T08      |
| R07         | D05, D06, D08      | T01, T07, T08      |
| R08         | D03, D07, D08      | T03, T08           |

การอนุมัติดำเนินงาน monitoring ไม่ใช่ runtime acceptance และไม่ครอบคลุมการลบ legacy หรือรัน migration; ใช้หลักฐาน current scope ตาม [Tasks](tasks.md) ก่อนปิดงานจริง

## D09: Bounded baseline inventory (2026-11-19)

Source inventory นี้รองรับ validation slice และการตรวจ monitoring ที่มีอยู่ ยังไม่ exhaustive สำหรับ removal และไม่พิสูจน์ว่าไม่มี external consumers

| กลุ่ม | หลักฐาน | การตัดสินใจรอบนี้ |
| --- | --- | --- |
| Monitoring/routes | `apps/web/src/app/App.tsx`, `CameraSetupPage.tsx`, `LiveSessionPage.tsx` | คง setup/live/summary; activities/exercises redirect ไป monitor อยู่แล้ว ไม่เปลี่ยน routes |
| Assessment | `services/api-go/internal/handler/product.go`, `services/api-go/internal/repository/postgres.go` | คง assessment endpoints และ `symptom_assessments`; ไม่เปลี่ยน deletion |
| Health profile | handler/repository เดียวกัน, `database/migrations/000006_add_health_profiles.up.sql` | คง GET/PUT/DELETE และ `health_profiles`; ไม่เปลี่ยน consent |
| Activities/plan | `services/api-go/internal/product/activity_plan.go`, handler `/activities`, `/exercises`, `/activity-plan`, `internal/handler/activity_plan_test.go` | คง APIs, compatibility aliases และ tests |
| Educational flow | `services/api-go/internal/product/clinical_flow.go`, `internal/handler/clinical_flow_test.go` | คง catalog และ safety boundaries ไม่เพิ่ม clinical advice |
| Sessions/readers | `services/api-go/internal/repository/postgres.go`, `database/migrations/000008_add_session_posture_summary.up.sql`, `apps/web/src/services/product.ts` | คง `exercise_sessions` และ aggregate columns ไม่มี migration/table ใหม่ |
| Auth/consent/account/chat | protected/consent routes และ `docs/privacy-and-security.md` | คง access, retention, deletion และ provider behavior เดิม |

Validation ทำให้ required summary fields และ `elapsed_seconds` ปฏิเสธ missing/null แทน zero value ตาม OpenAPI เดิม ยังยอมรับ explicit zero, valid maximum และ summary ที่ omitted/null ไม่เปลี่ยน client signature/storage model การย้อนเฉพาะ code patch ไม่ต้องย้อนข้อมูล เพราะไม่ได้แก้ DB

Session update ใช้ local JSON decoder, exact-key allowlist ทั้ง request/summary และ EOF check ให้ตรง `additionalProperties: false` โดยไม่เปลี่ยน endpoint อื่น Valid client payload และ compatibility alias เดิมยังรองรับ; unknown/case-variant fields และหลาย JSON documents จะได้ 422 ตาม contract

ต้องตรวจต่อ: PostgreSQL retry/ownership/concurrency ยังไม่ได้ทดสอบ SQL ปัจจุบัน assign totals แทน increment แต่ finish ซ้ำยังตั้ง `completed_at = now()` ใหม่ จึงยังอ้าง idempotency ของผลทั้งหมดไม่ได้
