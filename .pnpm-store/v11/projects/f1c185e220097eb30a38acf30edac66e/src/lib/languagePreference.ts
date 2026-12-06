export type SupportedLanguage = 'th' | 'en'

const languageStorageKey = 'kineguide:language'

export function saveLanguagePreference(language: SupportedLanguage) {
  try {
    localStorage.setItem(languageStorageKey, language)
  } catch {
    // The current page can still change language when storage is blocked.
  }
}

export function getLanguagePreference(): SupportedLanguage {
  try {
    const savedLanguage = localStorage.getItem(languageStorageKey)
    if (savedLanguage === 'th' || savedLanguage === 'en') return savedLanguage
  } catch {
    // Use browser preferences when storage is unavailable.
  }

  try {
    const languages = navigator.languages
    const preferences = languages?.length ? languages : [navigator.language]

    for (const preference of preferences) {
      const language = preference.toLowerCase().split('-')[0]
      if (language === 'th' || language === 'en') return language
    }
  } catch {
    return 'en'
  }

  return 'en'
}
