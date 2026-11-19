# Posture Monitoring Pivot Implementation Plan

สถานะ: Approved requirements; monitoring implementation เริ่มแล้ว 2026-11-19
วันที่: 2026-11-19
Goal: ทำให้ seated posture monitoring เป็น flow หลัก โดยรักษาความไม่แน่นอนของผล ข้อมูลผู้ใช้ และ compatibility
Architecture: Browser ประมวลผลกล้อง/pose และ deterministic feedback; Go เป็น public API และเจ้าของ PostgreSQL; Python เป็น internal stateless service
Tech Stack: React, TypeScript, Go, PostgreSQL และ Python AI service ตาม repository เดิม
Spec: [Requirements](requirements.md), [Design](design.md)

สำหรับผู้ทำงาน: อ่านทั้งสองสเปกก่อนเริ่ม ใช้ execution workflow ที่ตรงคำสั่งผู้ใช้; เอกสารนี้ไม่อนุญาต subagent dispatch, commit, push, deploy, provider calls หรือ database execution

## กติกาการทำงาน

- ลำดับ SDD คือยืนยัน Requirements ก่อนยืนยัน Design แล้วจึงเริ่ม implementation ตาม Tasks; การมีไฟล์ครบไม่เท่ากับอนุมัติรายละเอียด
- ใช้ `[ ]` รอดำเนินการ, `[/]` กำลังทำ, `[x]` ผ่าน verification/review แล้ว และ `[?]` ติด decision/access/permission จริง
- `tasks.md` เป็น decomposition ของ feature; เมื่อเริ่มทำจริงให้เชื่อม task ID เข้าส่วนงานใน root `TODO.md` ตามกติกา repository ไม่สร้าง global tracker เพิ่ม
- เริ่มจาก task แรกที่ dependencies พร้อม อ่าน source/rules/skills ปัจจุบันก่อนแก้ ห้ามถือ source inspection หรือ test run ในอดีตเป็นผลผ่านรอบใหม่
- Behavior changes ใช้ failing regression test ก่อนเมื่อมี test seam แล้วแก้เฉพาะ gap ที่พิสูจน์ได้ ไม่เขียนระบบซ้ำหากของเดิมผ่าน acceptance อยู่แล้ว
- รักษา auth/consent/account lifecycle, camera privacy, uncertainty, bilingual copy และ design system ไม่มี dependency หรือ clinical threshold ใหม่ในแผนนี้
- ขอ authorization สำหรับ specialist/reviewer แบบมีขอบเขตก่อน dispatch; high-risk changes ต้องมี independent review ห้ามใช้ self-review แทน

## Review Focus

ความเสี่ยงต่อไปนี้ต้องมีเคสใน task เจ้าของ ไม่ใช่เพียงตรวจ happy path:

- T03: เปลี่ยน route หรือ permission ล้มเหลวระหว่างเปิดกล้อง ต้องไม่เหลือ tracks/timers และต้องลองใหม่ได้
- T04: Recalibration ล้มเหลวหลังมีผลเดิม ต้องไม่ใช้ baseline เก่าเพิ่มยอด และต้องไม่ล้างยอดเดิม
- T05: Tab hidden, inference stall และการปัดวินาที ต้องไม่เพิ่ม assessed time หรือทำสัดส่วนผิด denominator
- T06: Server บันทึก finish แล้ว response หาย การ retry ต้องไม่เพิ่มผลซ้ำหรือแสดงข้อมูลข้ามผู้ใช้
- T07: Legacy consumer หรือ historical row ที่ยังใช้งาน ต้องไม่ถูกทำลายเพราะชื่อ field/table มีคำเก่า

## Gates ที่ยังไม่ผ่าน

- [x] G01: ผู้ใช้อนุมัติ requirements และ acceptance criteria เมื่อ 2026-11-19
- [x] G02: ยืนยัน monitoring scope, keep legacy, และใช้ API/schema เดิม; removal/migration ยัง blocked
- [/] G03: ผู้ใช้อนุญาต independent reviewer แล้ว; validation slice ผ่าน scoped review ส่วน high-risk scope ที่ยังไม่ตรวจยังปิดไม่ได้

G01/G02 block implementation ที่ต้องอาศัย decision นั้น ส่วน G03 block การปิดงาน high-risk ไม่ block การเตรียมหลักฐานแบบปลอดภัย DEC03 ต้องขอ target/data/recovery authorization เฉพาะเมื่อจะรัน migration; DEC04 ปัจจุบันคง chat เดิม ไม่ block monitoring

## T01: ตรวจ baseline และกำหนด scope ที่อนุมัติ

Requirement: R01, R02, R07, R08 | Design: D01, D02, D06, D08 | Dependencies: ไม่มี; ทำ discovery แบบ read-only ได้

Paths: `apps/web/src/app/App.tsx`, `apps/web/src/routes/CameraSetupPage.tsx`, `apps/web/src/routes/LiveSessionPage.tsx`, `apps/web/src/services/product.ts`, `packages/contracts/openapi/kineguide-api.yaml`, `services/api-go/internal/product/model.go`, `services/api-go/internal/repository/postgres.go`, `database/migrations/`, `docs/seated-monitoring-flow.md`

Interface: ใช้ current routes/API/schema เป็น input; ส่งมอบ inventory และ decision records ใน D08 ไม่สร้าง runtime interface ใหม่

- [/] เทียบ source/tests/docs ของ setup -> create session -> live -> calibration -> finish -> summary; มี unit/E2E evidence แต่ persistence acceptance ยังไม่ครบ
- [/] ทำ consumer/data inventory; D09 บันทึกขอบเขตที่ตรวจแล้ว ยังไม่ใช่ exhaustive inventory สำหรับ removal
- [/] คง legacy และ contract/schema เดิม; ยังไม่มีรายการ deprecate/remove ที่อนุมัติ
- [/] ผู้ใช้อนุมัติดำเนินงาน monitoring; ยังไม่มีหลักฐานการอนุมัติ Design แยกตามลำดับ

ผ่านเมื่อ: inventory มี source paths และ consumers รองรับทุก proposed removal; requirements/design decisions ที่ slice ถัดไปใช้ได้รับการยืนยัน ไม่มีการนับการเขียนสเปกเป็นผล runtime ผ่าน

## T02: ตรึง public contract และ data invariants

Requirement: R05, R06 | Design: D04, D05 | Dependencies: T01, G01/G02 สำหรับ contract ที่เกี่ยวข้อง

Paths: `packages/contracts/openapi/kineguide-api.yaml`, `services/api-go/internal/handler/openapi.json`, `services/api-go/internal/product/model.go`, `services/api-go/internal/handler/product.go`, `services/api-go/internal/handler/product_test.go`, `apps/web/src/services/product.ts`

Interface: ใช้ `PostureSummaryResponse`, `SessionResponse`, `PostureSession` และ `updateSession` เดิมเป็น baseline; output คือ field/status/nullability/error matrix ที่ทุก producer/consumer ใช้ตรงกัน หากเปลี่ยน signature ให้ระบุ exact delta ใน D05 ก่อนแก้ผู้ใช้ interface

- [x] ระบุ validation ของ non-negative whole seconds/counts, observed <= elapsed, supported framing/method version และ `posture_summary: null` เมื่อยังประเมินไม่ได้
- [x] เขียน/ตรวจ contract regression cases สำหรับ missing, null, negative, fractional, overflow, unknown version และ summary เกิน elapsed; expected status/error ตรง OpenAPI; missing-field gap แก้แล้ว
- [x] แก้เฉพาะ contract gap ที่ยืนยันแล้วใน Go handler และ regression test โดยไม่เพิ่ม API/table
- [/] รัน `corepack pnpm openapi:lint` และ focused Go/web checks; full Go group มี unrelated existing auth failure ต้องคงไว้ตรวจต่อ

ผ่านเมื่อ: canonical contract, Go และ client ตรงกัน และเคส valid/invalid/null ผ่านตาม matrix; contract approval ไม่ใช่สิทธิ์รัน migration

## T03: ยืนยัน setup, camera lifecycle และ recovery

Requirement: R01, R02, R08 | Design: D02, D07 | Dependencies: T01; T02 เฉพาะเมื่อมี contract delta

Paths: `apps/web/src/routes/CameraSetupPage.tsx`, `apps/web/src/routes/LiveSessionPage.tsx`, `apps/web/src/routes/CalibrationPage.tsx`, `apps/web/src/features/camera/useCamera.ts`, `apps/web/src/features/pose/usePoseTracking.ts`, tests ที่อยู่คู่ไฟล์ และ `apps/web/e2e/seated-flow.spec.ts`

Interface: สร้าง session ผ่าน product client เดิมก่อนเข้า live; ขอ camera จาก action ใน live เท่านั้น; ไม่เพิ่ม calibration route step หรือ persistence ของ baseline

- [ ] เพิ่ม regression ของ consent/seated intent, create-session failure และการไม่เรียกกล้องก่อน Start Camera
- [ ] เพิ่มเคส denied/unsupported/model-load failure, pause/resume, route exit และ unmount; assert stop tracks/cancel loops/cleanup resources และ retry ที่ไม่ซ้อน pipeline
- [ ] แก้เฉพาะ lifecycle gap พร้อมไทย/English และ focus/error recovery โดยไม่เปลี่ยน auth/consent policy
- [ ] รัน focused camera, pose tracking และ route tests; ทดสอบ E2E ที่ไม่ใช้ข้อมูลจริง พร้อมตรวจ browser network ว่าไม่มี raw media/landmarks ออกจาก browser

ผ่านเมื่อ: ลำดับ R01 ถูกต้อง ไม่มีทรัพยากรค้างใน exit paths ที่ทดสอบ และ permission failure ไม่กลายเป็นผล posture ที่มั่นใจ; camera mock ไม่แทนการยืนยันอุปกรณ์จริง

## T04: ยืนยัน calibration และ deterministic feedback

Requirement: R02, R03, R04 | Design: D03 | Dependencies: T03

Paths: `apps/web/src/features/pose/usePostureMonitor.ts`, `apps/web/src/features/pose/seatedCalibration.ts`, `apps/web/src/features/pose/seatedMetrics.ts`, `apps/web/src/features/pose/cameraFramingQuality.ts`, `apps/web/src/features/pose/postureFeedbackEngine.ts` และ `.test.ts` ของแต่ละไฟล์

Interface: ใช้ `usePostureMonitor`, `CALIBRATION_SAMPLE_TARGET = 30`, `METHOD_VERSION = 'seated-baseline-v1'` และ summary seam เดิม; ไม่เปลี่ยน thresholds/method semantics โดยไม่ทบทวน D03/T02

- [ ] ทดสอบ quality filtering, samples ไม่พอ, stale/missing landmarks, หลายคน และขอบเขต debounce/hysteresis ด้วย clock/inputs ที่กำหนดได้
- [ ] ทดสอบ recalibration invalidates baseline ทันที; failure ไม่คืน baseline เก่าและไม่ล้าง totals; framing เปลี่ยนแล้วไม่รวมผลต่าง mode
- [ ] แก้ gap โดยคง `low_confidence`/`unable_to_assess` และ technical reasons; ไม่ให้ LLM หรือ UI fallback สร้าง confident state
- [ ] รัน focused calibration, metrics, framing, feedback engine และ monitor tests; ระบุพิกัด หน่วย confidence assumptions และเหตุผลค่าที่เปลี่ยน หากไม่มีการเปลี่ยนให้บันทึกว่าคงเดิม

ผ่านเมื่อ: state transitions และ boundary cases deterministic, ไม่มี mixed-framing summary และข้อความไม่อ้าง clinical correctness

## T05: ยืนยัน clock, coverage และ reminder semantics

Requirement: R04, R05 | Design: D04 | Dependencies: T02, T04

Paths: `apps/web/src/features/monitor/sessionClock.ts`, `apps/web/src/features/pose/postureSessionAccumulator.ts`, `apps/web/src/features/pose/sessionCoverage.ts`, `apps/web/src/features/reminders/breakReminderEngine.ts`, tests คู่ไฟล์ และ `apps/web/src/routes/LiveSessionPage.test.tsx`

Interface: `PostureSessionAccumulator.record/pause/toSummaryInput` และ `getSessionCoverage` เดิม; `assessed = good + needs_adjustment`, `unobserved = elapsed - assessed - unassessed` ภายใต้ valid-input checks ไม่เพิ่ม field persistence ใหม่

- [ ] เพิ่ม boundary tests ของ timestamps, MAX_FRAME_GAP_MS, pause/resume, tab visibility/background opt-in, rounding และ zero denominator
- [ ] Assert ไม่สะสม frame gaps เป็น assessed, invalid coverage คืน unavailable, alignment ratio ใช้ assessed denominator และ coverage แสดงแยก
- [ ] ทดสอบ reminder controls/counts; การรับทราบเพิ่ม count ตามกติกา แต่ copy ต้องไม่สรุปว่าพักจริง
- [ ] แก้เฉพาะ gap แล้วรัน focused clock/accumulator/coverage/reminder/live tests; ตรวจ null ต่างจาก zero ในผลที่ส่งต่อ T06

ผ่านเมื่อ: totals สอดคล้อง elapsed ทุกเคสที่ยอมรับ และไม่มี UI claim ว่า session duration คือเวลานั่งที่ตรวจยืนยัน

## T06: ยืนยัน save/retry, ownership และ summary readers

Requirement: R05, R06 | Design: D04, D05 | Dependencies: T02, T05; G03 ต้องผ่านก่อนปิด high-risk change

Paths: `apps/web/src/routes/LiveSessionPage.tsx`, `apps/web/src/routes/SessionSummaryPage.tsx`, `apps/web/src/routes/HistoryPage.tsx`, `apps/web/src/routes/ProgressPage.tsx`, tests คู่ไฟล์, `apps/web/e2e/session-retry.spec.ts`, `services/api-go/internal/handler/product.go`, `services/api-go/internal/handler/product_test.go`, `services/api-go/internal/product/store.go`, `services/api-go/internal/repository/postgres.go`

Interface: `updateSession` ใช้ frozen finish payload และ response ตาม T02; readers ใช้ saved `PostureSession` ผ่าน client เดิม ไม่ใช้ local unsaved assessment เป็นแหล่งข้อมูลสำเร็จ

- [ ] เพิ่ม tests ของ failed save/retry, double finish, server-saved/response-lost, zero duration, null/invalid summary และ reload โดยไม่สมมติว่าคืน memory snapshot ได้
- [ ] เพิ่ม owner/unauthenticated/expired/invalid/deleted/cross-user cases สำหรับ session read/update และตรวจ no sensitive payload logs
- [ ] ยืนยัน server update semantics กับ repeated/concurrent identical finish หากต้องเพิ่ม transaction/idempotency behavior ให้ระบุใน D05 และขอ review ตามความเสี่ยงก่อนถือว่าพร้อมใช้
- [ ] แก้ gap ทั้ง write/read path; ทดสอบ summary/history/analytics loading/empty/failure/retry และไม่เปลี่ยน missing เป็น zero
- [ ] รัน focused web/Go regression และ authorized synthetic-DB integration ที่จำเป็น; รวบรวม diff/contracts/test evidence สำหรับ independent reviewer ที่ได้รับอนุญาต

ผ่านเมื่อ: ไม่บันทึก/นับซ้ำ ไม่รั่วข้าม owner, readers ตรง saved response และ high-risk delta มี review ผ่าน; หาก integration/review ยังทำไม่ได้ ให้ BLOCKED ไม่อ้างพร้อม release

## T07: ย้าย legacy เฉพาะรายการที่อนุมัติ

Requirement: R07 | Design: D05, D06, D08 | Dependencies: T01/DEC01, T02/DEC02, T06; DEC03 และ G03 เมื่อมี data migration

Paths สำหรับ inventory ไม่ใช่ blanket write scope: `apps/web/src/app/App.tsx`, `apps/web/src/routes/ProfilePage.tsx`, `apps/web/src/services/product.ts`, `services/api-go/internal/product/clinical_flow.go`, `services/api-go/internal/product/activity_plan.go`, `services/api-go/internal/handler/clinical_flow_test.go`, `services/api-go/internal/handler/activity_plan_test.go`, `services/api-go/internal/repository/postgres.go`, `database/migrations/`

Interface: keep/deprecate/remove matrix จาก T01 และ compatibility contract จาก T02 เท่านั้น; ชื่อ `exercise_sessions` ไม่ใช่คำสั่ง rename/drop และไม่สร้าง `PostureSummary` table โดยปริยาย

- [ ] แยก exact UI/API/schema write set และ regression cases ของ consumers/rows เก่าจาก inventory; ห้ามเริ่ม removal ก่อนผู้ใช้ยืนยันรายการ
- [ ] เปลี่ยน entry points/copy หรือ deprecate ตาม matrix โดยรักษา safety disclaimers, account lifecycle, sessions/history และ AI chat เดิม
- [ ] ถ้าไม่จำเป็นต้องเปลี่ยน schema ให้บันทึกเหตุผลและจบ data-work branch โดยไม่สร้าง migration; ถ้าจำเป็นให้เลือกเลข migration ใหม่จาก HEAD ปัจจุบัน ห้ามแก้ไฟล์ที่ applied แล้ว
- [ ] ก่อนรัน migration ระบุ target/ownership/data impact, backup/restore หรือ forward recovery และขอ exact authorization; ทดสอบ old/new readers, constraints, row preservation และ recovery ในฐาน synthetic ที่ได้รับอนุญาต
- [ ] รัน consumer/contract/deletion regressions และส่ง high-risk diff พร้อมผลตรวจให้ independent review; rollback application ต้องใช้ข้อมูลใน compatibility window ได้

ผ่านเมื่อ: ไม่มี consumer/data loss ที่ขัดกับ decision, compatibility/recovery มีหลักฐานและ required review ผ่าน; ถ้ายังไม่ตัดสินใจ removal ให้ task คง pending/blocked ไม่ลบเชิงคาดเดา

## T08: ตรวจ end-to-end, reconcile docs และปิด acceptance

Requirement: R01, R02, R03, R04, R05, R06, R07, R08 | Design: D01-D08 | Dependencies: T03-T07 ตาม approved scope; ข้อที่ตัดออกต้องแก้ requirements/design ให้ชัด ไม่ข้าม gate เงียบ ๆ

Paths: `apps/web/e2e/seated-flow.spec.ts`, `apps/web/e2e/session-retry.spec.ts`, `apps/web/e2e/history.spec.ts`, `apps/web/e2e/analytics.spec.ts`, `README.md`, `docs/seated-monitoring-flow.md`, `docs/seated-metrics-and-calibration-specification.md`, `docs/privacy-and-security.md`, สเปกทั้งสามไฟล์นี้ และ root `TODO.md` ของงานจริง

Interface: approved requirements และ matching code/contracts/check evidence เป็น input; output คือ acceptance record ต่อ R01-R08 ระบุ PASS/FAIL/BLOCKED/NOT APPLICABLE พร้อมเหตุผล ไม่ใช่ runtime API ใหม่

- [ ] เพิ่ม/รัน journey regression ของ consent/setup/start/calibrate/pause/retry/finish/summary/history รวม failure paths และ account access controls ที่ได้รับผลกระทบ
- [ ] ตรวจ 320/768/1024/1440 CSS px, zoom, long content, keyboard/focus, reduced motion และ relevant async states บันทึกว่าใช้ emulation หรือ real device; หาก render ไม่ได้ให้ visual verification BLOCKED
- [ ] Reconcile README และ flow/metric/privacy docs กับ implementation โดยไม่อ้าง retention enforcement หรือ clinical review ที่ยังไม่มี
- [ ] รัน verification groups เฉพาะที่ได้รับผลกระทบตามรายการถัดไป ตรวจ diff และ independent reviews ที่บังคับ; ผลไม่ผ่านยังต้องเปิด task ค้าง
- [ ] บันทึก acceptance evidence ก่อนเอาส่วนงานที่เสร็จออกจาก root TODO; หยุด processes/containers ที่งานนี้เริ่ม และคง task/decision ที่ยังไม่เสร็จไว้

## Planned Verification Commands

คำสั่งทั้งหมดในหัวข้อนี้เป็นแผน ยังไม่ได้รันเพื่อรับรอง pivot ต้อง inspect scripts/config/dependencies และผลต่อ filesystem/network/provider/database ก่อนรันจริง ไม่ใช้ DB หรือข้อมูลจริงโดยไม่มี authorization

Web จาก repository root:

```powershell
corepack pnpm format:check
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
$env:VITE_API_BASE_URL = '/v1'
corepack pnpm build
corepack pnpm --filter @kineguide/web test:e2e
```

ใช้ focused test files ของแต่ละ task ก่อน full group; รักษาและคืนค่า process environment เดิมของ `VITE_API_BASE_URL` หลัง build คำสั่ง build ไม่ใช่ deploy

Go จาก `services/api-go` เมื่อ Go/API/persistence ได้รับผลกระทบ:

```powershell
go fmt ./...
go vet ./...
go test ./...
go build ./cmd/server
go test -race ./...
```

`go fmt` แก้ source ได้จึงต้องตรวจ diff และไม่เก็บ unrelated formatting; race check ต้องรายงาน host limitation หากรันไม่ได้ Integration ต้องใช้ target ที่อนุมัติและห้ามถือ local data ว่าทิ้งได้

Contract ใช้ `corepack pnpm openapi:lint` หากแตะ integrated infrastructure ให้ตรวจ `docker compose config` แล้วทำ authorized runtime checks แยก; config ผ่านไม่พิสูจน์ service health Python ไม่อยู่ใน planned write scope หาก scope เปลี่ยนต้องเพิ่ม applicable Python verification group ก่อนปิดงาน

สำหรับการแก้เฉพาะสเปกรอบนี้: ตรวจ relative links/path references, requirement/task/dependency coverage, Markdown structure และ `git diff --check` รวมวิธีตรวจไฟล์ untracked โดยไม่ stage ไม่สร้าง artificial application tests

## Acceptance Record

| Requirement | Tasks เจ้าของ      | สถานะ implementation/evidence                   |
| ----------- | ------------------ | ----------------------------------------------- |
| R01         | T01, T03, T08      | ยังไม่ตรวจรอบ implementation                    |
| R02         | T01, T03, T04, T08 | ยังไม่ตรวจรอบ implementation                    |
| R03         | T04, T08           | ยังไม่ตรวจรอบ implementation                    |
| R04         | T04, T05, T08      | ยังไม่ตรวจรอบ implementation                    |
| R05         | T02, T05, T06, T08 | Required-value regression PASS; DB retry/concurrency acceptance ยังไม่ครบ |
| R06         | T02, T06, T08      | Scoped validation review PASS; ownership integration ยังไม่ครบ และ full Go suite FAIL |
| R07         | T01, T07, T08      | รอ exact legacy decisions และ verification      |
| R08         | T03, T08           | ยังไม่ตรวจ UX/runtime/review รอบ implementation |

ผลตรวจเอกสารต้องแยกจากตารางนี้ การสร้าง Requirements/Design/Tasks ไม่ใช่การทำ Posture Pivot สำเร็จ

## Execution Evidence: 2026-11-19

สถานะรวม PARTIAL ไม่มี commit/push/deploy/provider call/DB execution ไม่ลบ legacy หรือแก้ migrations Browser tests ใช้ synthetic camera/API fixtures ไม่ใช่กล้องหรือฐานข้อมูลจริง

- PASS: required summary fields และ `elapsed_seconds` แยก missing/null ออกจาก zero ตาม contract เดิม และส่ง validated values ไป store
- Red evidence: Go overlay ใช้ HEAD handler กับ tests ใหม่โดยไม่ย้อน workspace source; numeric summary missing/null ล้ม 10 cases และ elapsed tests ก่อนแก้ล้ม 2 cases (expected 422, actual 200)
- Red evidence เพิ่ม: unknown session field, unknown summary field และหลาย JSON documents ล้ม 3 cases ก่อนเปลี่ยนเฉพาะ session decoder (expected 422, actual 200)
- Red evidence จาก reviewer: case-variant session/summary keys ล้ม 2 cases (expected 422, actual 200) ก่อนเพิ่ม exact-key allowlist เพราะ Go decoder เพียงอย่างเดียวจับชื่อต่างตัวพิมพ์ไม่ได้
- PASS: `go test ./internal/handler -run '^TestUpdateSessionPostureSummary' -count=1 -v` ผ่าน 62 subcases รวม missing/null, zero, maximum, negative, fractional, overflow, wrong types, enums, sum เกิน elapsed, unknown/case-variant fields และหลาย JSON documents
- PASS: `go vet ./...`; `go build -o ../../.tmp-posture-validation/server.exe ./cmd/server`; `gofmt -d` ของสอง Go files ไม่มี output
- FAIL: `go test ./...` ล้ม `TestCurrentConsentStatesAndAuthorization/wrong_token_type`: expected `AUTH_REQUIRED`, actual `INVALID_TOKEN`; baseline ก่อน patch ก็ล้มเคสนี้ ไม่แก้ auth/test เพื่อกลบ failure
- BLOCKED: race check ขึ้น `go: -race requires cgo; enable cgo by setting CGO_ENABLED=1` ไม่เปลี่ยน host configuration
- BLOCKED: PostgreSQL retry/concurrency/isolation ยังไม่มี approved target/data/recovery; ถอด `TEST_DATABASE_URL` ชั่วคราวแล้วคืนค่าเดิมตอนตรวจ Go integration ที่ skip ไม่นับเป็น PASS
- PASS: `corepack pnpm --filter @kineguide/web test` ผ่าน 60 files / 322 tests รวม camera cleanup, recalibration failure, mixed framing, frame gaps, clock, reminder และ save retry เดิม
- PASS: Playwright seated-flow, session-retry, history, analytics ผ่าน 31 tests / 29.7s / exit 0 โดย import config เดิมลง temporary config เปลี่ยนเฉพาะ webServer เป็น undefined, reporter เป็น list และ baseURL เป็น manually managed localhost:5179
- E2E รอบ config เดิมรายงาน 31 ok แต่ค้าง shutdown และถูก interrupt จึงไม่นับ PASS; รอบ temporary config ข้างต้นจบจริงและ block external requests
- Browser evidence: Chromium emulation 320/768/1024/1440 CSS px ตรวจ overflow, keyboard/focus, empty/error/retry และ uncertainty ไทย/English; บางหน้ามี 200% zoom/reduced motion ไม่ได้ตรวจ real device หรือ manual visual acceptance ทุก live state
- PASS: independent reviewer ตรวจ supplied source/delta/contracts และ matching evidence รอบสุดท้าย ไม่มี finding ค้างสำหรับ summary/elapsed/exact-key validation; finding เรื่อง case-insensitive JSON ได้ reproduce และแก้แล้ว reviewer ไม่ใช้ shell/network/writes และไม่รัน tests เอง ไม่ใช่ review ทั้ง pivot

T01/T02 ยังไม่ปิด: inventory ไม่ exhaustive และ full Go group ยัง FAIL; T03-T05 มี regression evidence แต่ยังต้องเทียบ acceptance รายข้อ; T06/T08 ขาด DB/ownership/concurrency และ full Go suite ที่ผ่าน; T07 คง pending จนมี exact removal decision ไม่มีเหตุเพิ่ม migration ใน validation slice นี้

Web gate รอบนี้: `corepack pnpm format:check`, `corepack pnpm lint` (รวม OpenAPI lint), `corepack pnpm typecheck` และ `corepack pnpm build` โดย `VITE_API_BASE_URL=/v1` ผ่าน exit 0 ทั้งหมด คืน process environment เดิมหลัง build OpenAPI มี 2 explicitly ignored problems ตาม configuration เดิม Browser/unit evidence ไม่ใช่ integrated PostgreSQL acceptance

Cleanup: หยุด task-owned Vite/Playwright แล้ว ลบเฉพาะ temporary overlay/config/log/binary ใน `.tmp-posture-validation` หลังบันทึกผลนี้ ไม่ stage หรือแก้ `.claude/` และไม่ลบ tracker เพราะ acceptance ยังไม่ครบ
