interface ChatwootUser {
  avatar_url?: string
  custom_attributes?: Record<string, string | number | boolean>
  email?: string
  identifier_hash: string
  name?: string
  phone_number?: string
}

interface ChatwootSdkApi {
  user?: ChatwootUser
  identifier?: string | number
  hasLoaded?: boolean
  isOpen?: boolean
  deleteCustomAttribute: (key: string) => void
  reset: () => void
  setConversationCustomAttributes: (attributes: Record<string, string | number | boolean>) => void
  setCustomAttributes: (attributes: Record<string, string | number | boolean>) => void
  setLocale: (locale: string) => void
  setUser: (identifier: string, user: ChatwootUser) => void
  toggle: (state?: 'open' | 'close') => void
  toggleBubbleVisibility: (visibility: 'show' | 'hide') => void
}

declare global {
  interface Window {
    $chatwoot?: ChatwootSdkApi
    chatwootSDK?: {
      run: (options: { baseUrl: string, websiteToken: string }) => void
    }
    chatwootSettings?: Record<string, unknown>
  }
}

export {}
