import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { vi } from 'vitest'

import i18n from '@/lib/i18n'
import * as product from '@/services/product'
import { SessionSummaryPage } from './SessionSummaryPage'

vi.mock('@/services/product', () => ({
  getSession: vi.fn()
}))

function renderRoute() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/app/monitor/summary/session-1']}>
        <Routes>
          <Route
            element={<SessionSummaryPage />}
            path="/app/monitor/summary/:id"
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('SessionSummaryPage', () => {
  it('withholds inconsistent posture aggregates instead of presenting them as valid results', async () => {
    await i18n.changeLanguage('th')
    vi.mocked(product.getSession).mockResolvedValue({
      id: 'session-1',
      status: 'completed',
      metrics: {
        duration_seconds: 10,
        sitting_seconds: null,
        standing_seconds: null,
        good_alignment_seconds: 8,
        needs_adjustment_seconds: 8,
        alert_count: 0,
        break_count: 0,
        longest_sitting_seconds: null
      },
      posture_summary: {
        good_alignment_seconds: 8,
        needs_adjustment_seconds: 8,
        unassessed_seconds: 0,
        alert_count: 0,
        break_count: 0,
        framing_mode: 'upper_body',
        method_version: 'seated-baseline-v1'
      },
      started_at: '2026-08-28T09:00:00Z',
      completed_at: '2026-08-28T09:00:10Z',
      retention_until: '2027-08-28T09:00:00Z'
    })
    renderRoute()
    expect(
      await screen.findByText(i18n.t('session.invalidCoverage'))
    ).toBeVisible()
    expect(
      screen.queryByText(i18n.t('session.postureStatus'))
    ).not.toBeInTheDocument()
    expect(screen.queryByText('0:08')).not.toBeInTheDocument()
  })

  it('separates baseline comparison, unreliable observations and missing observation time', async () => {
    await i18n.changeLanguage('th')
    vi.mocked(product.getSession).mockResolvedValue({
      id: 'session-1',
      status: 'completed',
      metrics: {
        duration_seconds: 60,
        sitting_seconds: null,
        standing_seconds: null,
        good_alignment_seconds: 30,
        needs_adjustment_seconds: 10,
        alert_count: 0,
        break_count: 0,
        longest_sitting_seconds: null
      },
      posture_summary: {
        good_alignment_seconds: 30,
        needs_adjustment_seconds: 10,
        unassessed_seconds: 5,
        alert_count: 0,
        break_count: 0,
        framing_mode: 'upper_body',
        method_version: 'seated-baseline-v1'
      },
      started_at: '2026-08-28T09:00:00Z',
      completed_at: '2026-08-28T09:01:00Z',
      retention_until: '2027-08-28T09:00:00Z'
    })
    renderRoute()
    const coverage = await screen.findByRole('region', {
      name: i18n.t('session.coverageTitle')
    })
    expect(within(coverage).getByText('0:40')).toBeVisible()
    expect(within(coverage).getByText('0:05')).toBeVisible()
    expect(within(coverage).getByText('0:15')).toBeVisible()
    expect(
      screen.getByText(i18n.t('session.classificationUnavailable'))
    ).toBeVisible()
  })

  it('shows elapsed time without presenting unmeasured posture metrics', async () => {
    await i18n.changeLanguage('th')
    vi.mocked(product.getSession).mockResolvedValue({
      id: 'session-1',
      status: 'completed',
      metrics: {
        duration_seconds: 3600, // 1h
        sitting_seconds: 2700, // 45m
        standing_seconds: 900, // 15m
        good_alignment_seconds: 2400, // 40m
        needs_adjustment_seconds: 1200, // 20m
        alert_count: 3,
        break_count: 1,
        longest_sitting_seconds: 1800 // 30m
      },
      posture_summary: null,
      started_at: '2026-08-28T09:00:00Z',
      completed_at: '2026-08-28T10:00:00Z',
      retention_until: '2027-08-28T10:00:00Z'
    })

    renderRoute()

    expect(
      await screen.findByRole('heading', { name: 'เซสชันติดตามการนั่ง' })
    ).toBeVisible()
    expect(screen.getByText('เสร็จสิ้น')).toBeVisible()

    expect(screen.getByText('1 ชม. 0 น.')).toBeVisible()
    expect(
      screen.getByText('ไม่มีผลวิเคราะห์การนั่งสำหรับเซสชันนี้')
    ).toBeVisible()
    expect(screen.queryByText('อยู่ในเกณฑ์ดี')).not.toBeInTheDocument()
    expect(screen.queryByText('จำนวนการแจ้งเตือน')).not.toBeInTheDocument()
    expect(screen.queryByText('ช่วงเวลานั่งนานที่สุด')).not.toBeInTheDocument()
  })

  it.each([
    ['stopped', 'หยุดก่อนเสร็จ'],
    ['active', 'ยังไม่จบเซสชัน']
  ] as const)('renders %s state', async (status, label) => {
    await i18n.changeLanguage('th')
    vi.mocked(product.getSession).mockResolvedValue({
      id: 'session-1',
      status,
      metrics: {
        duration_seconds: 60,
        sitting_seconds: 60,
        standing_seconds: 0,
        good_alignment_seconds: 60,
        needs_adjustment_seconds: 0,
        alert_count: 0,
        break_count: 0,
        longest_sitting_seconds: 60
      },
      posture_summary: null,
      started_at: '2026-08-28T09:00:00Z',
      completed_at: null,
      retention_until: '2027-08-28T09:00:00Z'
    })

    renderRoute()

    expect(
      await screen.findByRole('heading', { name: 'เซสชันติดตามการนั่ง' })
    ).toBeVisible()
    expect(screen.getByText(label)).toBeVisible()
    if (status === 'active') {
      expect(screen.queryByText('หยุดก่อนเสร็จ')).not.toBeInTheDocument()
    }
  })

  it('renders real posture aggregates when posture_summary is available', async () => {
    await i18n.changeLanguage('th')
    vi.mocked(product.getSession).mockResolvedValue({
      id: 'session-1',
      status: 'completed',
      metrics: {
        duration_seconds: 3600,
        sitting_seconds: null,
        standing_seconds: null,
        good_alignment_seconds: 2400,
        needs_adjustment_seconds: 900,
        alert_count: 4,
        break_count: 2,
        longest_sitting_seconds: null
      },
      posture_summary: {
        good_alignment_seconds: 2400,
        needs_adjustment_seconds: 900,
        unassessed_seconds: 300,
        alert_count: 4,
        break_count: 2,
        framing_mode: 'upper_body',
        method_version: 'seated-baseline-v1'
      },
      started_at: '2026-08-28T09:00:00Z',
      completed_at: '2026-08-28T10:00:00Z',
      retention_until: '2027-08-28T10:00:00Z'
    })

    renderRoute()

    expect(
      await screen.findByRole('heading', { name: 'เซสชันติดตามการนั่ง' })
    ).toBeVisible()
    expect(screen.getByText('สถานะการนั่ง')).toBeVisible()
    expect(screen.getByText('มุมมองส่วนบน (ไหล่/ศีรษะ)')).toBeVisible()
    expect(screen.getByText('40:00')).toBeVisible() // 2400s
    expect(screen.getByText('15:00')).toBeVisible() // 900s
    expect(screen.getByText('4')).toBeVisible() // alert_count
    expect(screen.getByText('2')).toBeVisible() // break_count
    expect(
      screen.queryByText('ไม่มีผลวิเคราะห์การนั่งสำหรับเซสชันนี้')
    ).not.toBeInTheDocument()
  })
})
