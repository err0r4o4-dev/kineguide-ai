import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import '@/lib/i18n'
import i18n from '@/lib/i18n'
import { getLanguagePreference } from '@/lib/languagePreference'
import { LanguageButton } from './LanguageButton'

describe('LanguageButton', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('th')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('uses the selected Thai language on the next load of an English browser', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US'])
    await i18n.changeLanguage('en')
    const user = userEvent.setup()
    render(<LanguageButton />)

    await user.click(screen.getByRole('button', { name: 'ไทย' }))

    expect(i18n.resolvedLanguage).toBe('th')
    expect(getLanguagePreference()).toBe('th')
  })

  it('shows Thai and English together in the default selector', () => {
    render(<LanguageButton />)

    const thaiButton = screen.getByRole('button', { name: 'ไทย' })
    const englishButton = screen.getByRole('button', { name: 'English' })

    expect(thaiButton).toHaveTextContent(/^ไทย$/)
    expect(thaiButton).toHaveAttribute('aria-pressed', 'true')
    expect(englishButton).toHaveTextContent(/^EN$/)
    expect(englishButton).toHaveAttribute('aria-pressed', 'false')
  })

  it('changes language even when saving the preference is denied', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage denied', 'SecurityError')
    })
    const user = userEvent.setup()
    render(<LanguageButton />)

    await user.click(screen.getByRole('button', { name: 'English' }))

    expect(i18n.resolvedLanguage).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
  })

  it('keeps the selected language when the selector is mounted on another page', async () => {
    const user = userEvent.setup()
    const firstPage = render(<LanguageButton />)

    await user.click(screen.getByRole('button', { name: 'English' }))
    firstPage.unmount()
    render(<LanguageButton />)

    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(i18n.resolvedLanguage).toBe('en')
  })
})
