import { expect, test, type Page } from '@playwright/test'

const id = '864cb7ae-64dd-4db4-8200-000000000001'
const session = {
  id,
  status: 'active',
  manual_cycles: 0,
  elapsed_seconds: 0,
  posture_summary: null,
  started_at: '2026-11-01T00:00:00Z',
  completed_at: null,
  retention_until: '2027-11-01T00:00:00Z'
}

async function installFixtures(page: Page, initialDuration = 0) {
  let saveAttempts = 0
  const savedPayloads: unknown[] = []
  await page.addInitScript(() => {
    let calls = 0
    const streams: MediaStream[] = []
    Object.defineProperty(window, '__cameraCalls', { get: () => calls })
    Object.defineProperty(window, '__cameraTrackStates', {
      get: () =>
        streams.flatMap((stream) =>
          stream.getTracks().map((track) => track.readyState)
        )
    })
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => {
          calls += 1
          if (calls === 1) throw new DOMException('Denied', 'NotAllowedError')
          const canvas = document.createElement('canvas')
          canvas.width = 640
          canvas.height = 480
          const stream = canvas.captureStream(5)
          streams.push(stream)
          return stream
        }
      }
    })
  })
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    return ['127.0.0.1', 'localhost'].includes(url.hostname)
      ? route.continue()
      : route.abort()
  })
  await page.route('**/v1/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === '/v1/auth/refresh') {
      await route.fulfill({
        json: {
          access_token: 'synthetic-test-token',
          expires_in: 900,
          user: {
            id,
            email: 'test@example.com',
            display_name: 'ผู้ใช้ทดสอบ',
            created_at: session.started_at
          }
        }
      })
    } else if (path === '/v1/consents/current') {
      await route.fulfill({
        json: {
          consent: {
            id,
            policy_version: 'prototype-v3',
            camera_processing: true,
            session_summary_storage: true,
            ai_chat_storage: false,
            research_use: false,
            accepted_at: session.started_at,
            revoked_at: null
          }
        }
      })
    } else if (path === '/v1/sessions' && request.method() === 'POST') {
      await route.fulfill({ status: 201, json: session })
    } else if (path === `/v1/sessions/${id}` && request.method() === 'PATCH') {
      savedPayloads.push(request.postDataJSON())
      saveAttempts += 1
      await route.fulfill(
        saveAttempts === 1
          ? { status: 503, json: { error: { code: 'SERVICE_UNAVAILABLE' } } }
          : {
              json: {
                ...session,
                status: 'completed',
                completed_at: session.started_at
              }
            }
      )
    } else if (path === `/v1/sessions/${id}` && request.method() === 'GET') {
      await route.fulfill({
        json:
          saveAttempts > 1
            ? {
                ...session,
                status: 'completed',
                completed_at: session.started_at
              }
            : { ...session, elapsed_seconds: initialDuration }
      })
    } else {
      await route.abort()
    }
  })
  return { savedPayloads }
}

async function cameraCalls(page: Page) {
  return page.evaluate(
    () => (window as unknown as { __cameraCalls: number }).__cameraCalls
  )
}

for (const width of [320, 768, 1024, 1440]) {
  test(`notifications show real events and unread counts at ${width}px`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await installFixtures(page, 1501)
    await page.goto(`/app/sessions/${id}/live`)
    const menu = page.getByRole('button', { name: /^เมนูบัญชี/ })
    await expect(menu).toHaveAccessibleName(/ยังไม่ได้อ่าน 1 รายการ/)
    const finish = page.getByRole('button', { name: 'จบเซสชัน' })
    await finish.click()
    const alert = page.getByRole('alert')
    await expect(alert).toContainText('บันทึกเซสชันไม่สำเร็จ')
    await expect(menu).toHaveAccessibleName(/ยังไม่ได้อ่าน 1 รายการ/)
    await alert.getByRole('button', { name: 'ลองอีกครั้ง' }).click()
    await expect(menu).toHaveAccessibleName(/ยังไม่ได้อ่าน 2 รายการ/)

    if (width < 1024) {
      await page.getByRole('button', { name: 'เปิดเมนู' }).click()
    }
    await menu.press('Enter')
    await page
      .getByRole('menuitem', { name: 'การแจ้งเตือน 2 รายการยังไม่ได้อ่าน' })
      .press('Enter')
    const items = page.getByRole('article')
    await expect(items).toHaveCount(2)
    await expect(items.nth(0)).toContainText('บันทึกเซสชันแล้ว')
    await expect(items.nth(1)).toContainText('เตือนพัก')
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
    })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width)
    await page.getByRole('button', { name: 'อ่านทั้งหมดแล้ว' }).press('Enter')
    await expect(menu).toHaveAccessibleName('เมนูบัญชี')
    await page
      .getByRole('button', { name: 'ยังไม่ได้อ่าน', exact: true })
      .press('Enter')
    await expect(
      page.getByRole('heading', { name: 'ไม่มีรายการในตัวกรองนี้' })
    ).toBeVisible()
  })
}

for (const width of [320, 768, 1024, 1440]) {
  test(`background preference fits at ${width}px with enlarged text`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await installFixtures(page)
    await page.goto('/app/settings')
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
    })

    const section = page.getByRole('region', {
      name: 'การตรวจท่านั่งเบื้องหลัง'
    })
    const setting = section.getByRole('checkbox')
    await expect(setting).not.toBeChecked()
    await setting.focus()
    await expect(setting).toBeFocused()
    await page.keyboard.press('Space')
    await expect(setting).toBeChecked()
    expect(
      await section.evaluate((element) => {
        const bounds = element.getBoundingClientRect()
        return (
          bounds.left >= 0 &&
          bounds.right <= window.innerWidth &&
          element.scrollWidth <= element.clientWidth
        )
      })
    ).toBe(true)
  })

  test(`seated setup is responsive and keyboard operable at ${width}px`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await installFixtures(page)
    await page.goto('/app/monitor/calibration')
    await expect(page).toHaveURL('/app/monitor')
    await expect(
      page.getByRole('heading', { name: 'ตั้งค่ากล้องสำหรับโหมดนั่ง' })
    ).toBeVisible()
    const confirmation = page.getByRole('checkbox', {
      name: 'ฉันจะใช้กล้องขณะนั่งและจัดเฟรมให้เห็นจุดอ้างอิงตามคำแนะนำ'
    })
    const start = page.getByRole('button', { name: 'เริ่มติดตามการนั่ง' })
    await expect(start).toBeDisabled()
    await confirmation.focus()
    await expect(confirmation).toBeFocused()
    await page.keyboard.press('Space')
    await expect(confirmation).toBeChecked()
    await page.keyboard.press('Tab')
    await expect(start).toBeFocused()
    await expect(start).toBeEnabled()
    expect(await cameraCalls(page)).toBe(0)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true)
  })
}

test('explicit camera start, denial and retry, and save failure and retry preserve uncertainty', async ({
  page
}) => {
  const { savedPayloads } = await installFixtures(page)
  await page.goto('/app/monitor')
  await page
    .getByRole('checkbox', {
      name: 'ฉันจะใช้กล้องขณะนั่งและจัดเฟรมให้เห็นจุดอ้างอิงตามคำแนะนำ'
    })
    .check()
  await page.getByRole('button', { name: 'เริ่มติดตามการนั่ง' }).click()
  await expect(page).toHaveURL(`/app/sessions/${id}/live`)
  await expect(
    page.getByRole('heading', { name: 'เตรียมการตรวจท่านั่ง' })
  ).toBeVisible()
  await expect(
    page.getByText(
      'โหมดนั่งเป็นการยืนยันโดยผู้ใช้ ระบบยังไม่ตรวจจับการนั่งหรือยืนอัตโนมัติและไม่สามารถระบุระยะเวลาได้'
    )
  ).toBeVisible()
  expect(await cameraCalls(page)).toBe(0)
  await page.getByRole('button', { name: 'เปิดกล้องสำหรับโหมดนั่ง' }).click()
  await expect(
    page.getByText('ไม่ได้รับสิทธิ์ใช้งานกล้อง').first()
  ).toBeVisible()
  expect(await cameraCalls(page)).toBe(1)
  await page.getByRole('button', { name: 'เปิดกล้องสำหรับโหมดนั่ง' }).click()
  await expect.poll(() => cameraCalls(page)).toBe(2)
  await page.getByRole('button', { name: 'จบเซสชัน' }).click()
  await expect(page.getByRole('alert')).toContainText('บันทึกเซสชันไม่สำเร็จ')
  expect(savedPayloads).toHaveLength(1)
  expect(savedPayloads[0]).toEqual({
    status: 'completed',
    elapsed_seconds: expect.any(Number),
    manual_cycles: 0,
    posture_summary: null
  })
  await page
    .getByRole('alert')
    .getByRole('button', { name: 'ลองอีกครั้ง' })
    .click()
  await expect(page).toHaveURL(`/app/sessions/${id}/summary`)
  await expect(
    page.getByText('ไม่มีผลวิเคราะห์การนั่งสำหรับเซสชันนี้')
  ).toBeVisible()
  expect(savedPayloads).toHaveLength(2)
  expect(savedPayloads[1]).toEqual({
    status: 'completed',
    elapsed_seconds: expect.any(Number),
    manual_cycles: 0,
    posture_summary: null
  })
})

for (const width of [320, 360, 390, 768, 1024, 1440]) {
  test(
    'model failure releases tracks and permits keyboard retry at ' +
      width +
      'px',
    async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await installFixtures(page)
      const payloadDestinations: string[] = []
      page.on('request', (request) => {
        if (request.postDataBuffer()?.length) {
          payloadDestinations.push(new URL(request.url()).pathname)
        }
      })
      await page.goto('/app/sessions/' + id + '/live')
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%'
      })
      const start = page.getByRole('button', {
        name: 'เปิดกล้องสำหรับโหมดนั่ง'
      })
      await start.click()
      await expect(page.getByRole('alert')).toContainText(
        'ไม่ได้รับสิทธิ์ใช้งานกล้อง'
      )
      await start.click()
      await expect(page.getByRole('alert')).toContainText(
        'การตรวจจับจุดอ้างอิงขัดข้อง'
      )
      const trackStates = () =>
        page.evaluate(
          () =>
            (window as unknown as { __cameraTrackStates: string[] })
              .__cameraTrackStates
        )
      await expect.poll(trackStates).toEqual(['ended'])
      await start.focus()
      await expect(start).toBeFocused()
      await page.keyboard.press('Enter')
      await expect.poll(() => cameraCalls(page)).toBe(3)
      await expect(page.getByRole('alert')).toContainText(
        'การตรวจจับจุดอ้างอิงขัดข้อง'
      )
      await expect.poll(trackStates).toEqual(['ended', 'ended'])
      const bounds = await start.boundingBox()
      expect(bounds).not.toBeNull()
      expect(bounds!.x).toBeGreaterThanOrEqual(0)
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width)
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth
        )
      ).toBe(true)
      expect(payloadDestinations).toEqual([])
    }
  )
}

test('continues monitoring when hidden after opting in from settings', async ({
  page
}) => {
  await installFixtures(page)
  await page.goto('/app/settings')
  const setting = page.getByRole('checkbox', {
    name: 'ตรวจท่านั่งต่อเมื่อซ่อนแท็บ'
  })
  await expect(setting).not.toBeChecked()
  await setting.focus()
  await page.keyboard.press('Space')
  await expect(setting).toBeChecked()
  await page.locator('nav a[href="/app/monitor"]').click()
  await page
    .getByRole('checkbox', {
      name: 'ฉันจะใช้กล้องขณะนั่งและจัดเฟรมให้เห็นจุดอ้างอิงตามคำแนะนำ'
    })
    .check()
  await page.getByRole('button', { name: 'เริ่มติดตามการนั่ง' }).click()
  await expect(page).toHaveURL(`/app/sessions/${id}/live`)
  await expect(setting).toHaveCount(0)
  await expect(page.getByText(/เปิดการตรวจเบื้องหลังอยู่/)).toBeVisible()
  await page.getByRole('button', { name: 'เปิดกล้องสำหรับโหมดนั่ง' }).click()
  await expect.poll(() => cameraCalls(page)).toBe(1)

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => true
    })
    document.dispatchEvent(new Event('visibilitychange'))
  })

  await expect(
    page.getByRole('button', { name: 'พักการตรวจจับ' })
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'ตรวจจับต่อ' })
  ).not.toBeVisible()
  expect(await cameraCalls(page)).toBe(1)
  await page.goto('/app/settings')
  await expect(setting).not.toBeChecked()
})

test.describe('English uncertainty', () => {
  test.use({ locale: 'en-US' })
  test('explains that sitting classification is unavailable', async ({
    page
  }) => {
    await installFixtures(page)
    await page.goto(`/app/sessions/${id}/live`)
    await expect(
      page.getByText(
        'Seated mode is user-confirmed. Automatic sitting and standing detection and durations are unavailable.'
      )
    ).toBeVisible()
    expect(await cameraCalls(page)).toBe(0)
  })
})

for (const language of ['th', 'en'] as const) {
  test.describe(`summary coverage in ${language}`, () => {
    test.use({ locale: language === 'th' ? 'th-TH' : 'en-US' })
    test('shows assessed, unreliable, and unobserved time', async ({
      page
    }) => {
      await installFixtures(page)
      await page.route(`**/v1/sessions/${id}`, (route) =>
        route.fulfill({
          json: {
            ...session,
            status: 'completed',
            elapsed_seconds: 120,
            completed_at: session.started_at,
            posture_summary: {
              good_alignment_seconds: 40,
              needs_adjustment_seconds: 20,
              unassessed_seconds: 15,
              alert_count: 1,
              break_count: 0,
              framing_mode: 'upper_body',
              method_version: 'seated-baseline-v1'
            }
          }
        })
      )
      await page.goto(`/app/sessions/${id}/summary`)
      await expect(
        page.getByText(
          language === 'th' ? 'ระยะเวลาที่ประเมิน' : 'Assessment coverage',
          { exact: true }
        )
      ).toBeVisible()
      await expect(
        page
          .getByText(
            language === 'th'
              ? 'เทียบกับท่านั่งอ้างอิงได้'
              : 'Compared with reference seated alignment',
            { exact: true }
          )
          .locator('..')
      ).toContainText('1:00')
      await expect(
        page
          .getByText(
            language === 'th'
              ? 'ระยะเวลาที่ยังประเมินไม่ได้'
              : 'Unassessed Time',
            { exact: true }
          )
          .locator('..')
      ).toContainText('0:15')
      await expect(
        page
          .getByText(
            language === 'th' ? 'ไม่มีข้อมูลที่สังเกตได้' : 'Unobserved time',
            { exact: true }
          )
          .locator('..')
      ).toContainText('0:45')
    })
  })
}
