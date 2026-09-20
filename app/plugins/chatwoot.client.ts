import { PAYMENT_RETURN_PLAYER_DATA_REFRESH_EVENT } from '~/utils/paymentReturnEvents'

interface ChatwootProfile {
  avatarUrl?: string
  customAttributes: Record<string, string | number | boolean>
  email?: string
  identifier: string
  identifierHash: string
  name: string
}

type ChatwootMessageRecord = Record<string, unknown>

const CHATWOOT_READY_TIMEOUT_MS = 15_000
const CHATWOOT_PROFILE_REFRESH_DELAY_MS = 1_000
const CHATWOOT_INSECURE_URL_ERROR = 'Support chat requires an HTTPS endpoint on secure pages.'

function createAuthorizationHeader(token: string, tokenType: string | null) {
  const normalizedType = tokenType?.trim() || 'Bearer'
  return `${normalizedType} ${token}`
}

function getRecord(value: unknown): ChatwootMessageRecord | null {
  return typeof value === 'object' && value && !Array.isArray(value)
    ? value as ChatwootMessageRecord
    : null
}

function isAgentMessage(event: Event) {
  const detail = event instanceof CustomEvent ? getRecord(event.detail) : null
  const message = getRecord(detail?.message) || detail
  const messageType = message?.message_type ?? message?.messageType
  return messageType === 1 || messageType === 'outgoing'
}

export default defineNuxtPlugin(() => {
  const config = useRuntimeConfig()
  const { authReady, authToken, authTokenType, authUserKey, ensureFreshAuthToken, user } = useAuth()
  const baseUrl = String(config.public.chatwootBaseUrl || '').trim().replace(/\/+$/, '')
  const websiteToken = String(config.public.chatwootWebsiteToken || '').trim()
  const unreadCount = useState('support-chat-unread-count', () => 0)
  let currentIdentifier = ''
  let currentUserKey = ''
  let identityGeneration = 0
  let identityResetPromise: Promise<void> = Promise.resolve()
  let readyPromise: Promise<void> | null = null
  let syncPromise: Promise<boolean> | null = null
  let syncPromiseGeneration = -1
  let syncPromiseUserKey = ''
  let sdkErrorGeneration = 0
  let chatWindowOpen = false
  let warnedMissingConfig = false
  let profileRefreshTimer: number | null = null
  let resetPending = false
  let resetFailed = false
  let sdkStarted = false
  let attributesPromise: Promise<boolean> | null = null
  let attributesGeneration = -1
  const route = useRoute()

  function hasConfig() {
    return Boolean(baseUrl && websiteToken)
  }

  function canLoadChatwoot() {
    try {
      const resolvedBaseUrl = new URL(baseUrl, window.location.origin)
      if (!['http:', 'https:'].includes(resolvedBaseUrl.protocol)) return false
      return window.location.protocol !== 'https:' || resolvedBaseUrl.protocol === 'https:'
    } catch {
      return false
    }
  }

  function warnMissingConfigOnce() {
    if (warnedMissingConfig) return
    warnedMissingConfig = true
    console.warn('[chatwoot] Missing NUXT_PUBLIC_CHATWOOT_BASE_URL or NUXT_PUBLIC_CHATWOOT_WEBSITE_TOKEN.')
  }

  function isCurrentIdentity(userKey: string, generation: number) {
    return Boolean(userKey) && authUserKey.value === userKey && identityGeneration === generation
  }

  function loadChatwoot() {
    if (!canLoadChatwoot()) return Promise.reject(new Error(CHATWOOT_INSECURE_URL_ERROR))
    if (window.$chatwoot?.hasLoaded) return Promise.resolve()
    if (readyPromise) return readyPromise

    readyPromise = new Promise<void>((resolve, reject) => {
      let settled = false

      const finish = (error?: Error) => {
        if (settled) return
        settled = true
        window.clearTimeout(timeoutId)
        window.removeEventListener('chatwoot:ready', handleReady)
        if (error) reject(error)
        else resolve()
      }
      const handleReady = () => {
        window.$chatwoot?.toggleBubbleVisibility('hide')
        window.$chatwoot?.toggle('close')
        finish()
      }
      const runSdk = () => {
        if (settled || sdkStarted) return
        try {
          if (!window.chatwootSDK) {
            finish(new Error('Chatwoot SDK is unavailable.'))
            return
          }
          sdkStarted = true
          window.chatwootSDK.run({ baseUrl, websiteToken })
        } catch (error) {
          sdkStarted = false
          finish(error instanceof Error ? error : new Error('Unable to initialize Chatwoot SDK.'))
        }
      }
      const timeoutId = window.setTimeout(() => {
        finish(new Error('Timed out while loading Chatwoot support chat.'))
      }, CHATWOOT_READY_TIMEOUT_MS)

      window.addEventListener('chatwoot:ready', handleReady)
      window.chatwootSettings = {
        enableEndConversation: false,
        hideMessageBubble: true,
        locale: 'en',
        position: 'right',
        showUnreadMessagesDialog: true,
        useBrowserLanguage: true,
      }

      if (window.chatwootSDK) {
        runSdk()
        return
      }

      const existingScript = document.querySelector<HTMLScriptElement>('script[data-phiboss-chatwoot="true"]')
      if (existingScript) {
        existingScript.addEventListener('load', runSdk, { once: true })
        existingScript.addEventListener('error', () => finish(new Error('Unable to load Chatwoot SDK.')), { once: true })
        return
      }

      const script = document.createElement('script')
      script.async = true
      script.dataset.phibossChatwoot = 'true'
      script.src = `${baseUrl}/packs/js/sdk.js`
      script.addEventListener('load', runSdk, { once: true })
      script.addEventListener('error', () => finish(new Error('Unable to load Chatwoot SDK.')), { once: true })
      document.head.appendChild(script)
    }).catch((error) => {
      readyPromise = null
      const failedScript = document.querySelector<HTMLScriptElement>('script[data-phiboss-chatwoot="true"]')
      if (!window.chatwootSDK) failedScript?.remove()
      throw error
    })

    return readyPromise
  }

  async function fetchProfile(expectedUserKey: string) {
    await ensureFreshAuthToken(60, { silent: true })
    if (authUserKey.value !== expectedUserKey || !authToken.value) return null

    return await $fetch<ChatwootProfile>('/api/chatwoot/profile', {
      headers: {
        Authorization: createAuthorizationHeader(authToken.value, authTokenType.value),
      },
    })
  }

  function resetWidgetIdentity() {
    identityGeneration += 1
    currentIdentifier = ''
    currentUserKey = ''
    chatWindowOpen = false
    unreadCount.value = 0
    if (resetPending) return

    if (profileRefreshTimer !== null) {
      window.clearTimeout(profileRefreshTimer)
      profileRefreshTimer = null
    }

    const chatwoot = window.$chatwoot
    if (!chatwoot) {
      identityResetPromise = Promise.resolve()
      return
    }

    resetPending = true
    resetFailed = false
    const frame = document.getElementById('chatwoot_live_chat_widget') as HTMLIFrameElement | null
    const expectedOrigin = new URL(baseUrl, window.location.origin).origin
    identityResetPromise = new Promise<void>((resolve) => {
      let settled = false
      const finish = (failed = false) => {
        if (settled) return
        settled = true
        resetPending = false
        resetFailed = failed
        window.clearTimeout(timeoutId)
        window.removeEventListener('message', handleLoaded)
        resolve()
      }
      // resetTriggered suppresses chatwoot:ready in the SDK; the iframe still emits loaded.
      const handleLoaded = (event: MessageEvent) => {
        if (!frame || event.source !== frame.contentWindow || event.origin !== expectedOrigin) return
        if (typeof event.data !== 'string' || !event.data.startsWith('chatwoot-widget:')) return
        try {
          const payload = JSON.parse(event.data.slice('chatwoot-widget:'.length))
          if (payload?.event === 'loaded') finish()
        } catch {
          // Ignore unrelated or malformed frame messages.
        }
      }
      const timeoutId = window.setTimeout(() => finish(true), CHATWOOT_READY_TIMEOUT_MS)

      window.addEventListener('message', handleLoaded)
      try {
        chatwoot.toggle('close')
        // The SDK otherwise replays the previous user when the reset frame loads.
        delete chatwoot.user
        delete chatwoot.identifier
        chatwoot.reset()
      } catch {
        finish(true)
      }
    })
  }

  function syncPlayerIdentity(userKey: string) {
    const generation = identityGeneration
    if (currentUserKey === userKey && currentIdentifier) return Promise.resolve(true)
    if (
      syncPromise
      && syncPromiseGeneration === generation
      && syncPromiseUserKey === userKey
    ) {
      return syncPromise
    }

    syncPromiseGeneration = generation
    syncPromiseUserKey = userKey
    syncPromise = (async () => {
      await identityResetPromise
      if (resetFailed) throw new Error('Please refresh the page before opening support with this account.')
      if (!isCurrentIdentity(userKey, generation)) return false

      const profile = await fetchProfile(userKey)
      if (!profile || !isCurrentIdentity(userKey, generation)) return false

      await loadChatwoot()
      if (!window.$chatwoot || !isCurrentIdentity(userKey, generation)) return false

      const previousSdkErrorGeneration = sdkErrorGeneration
      window.$chatwoot.setUser(profile.identifier, {
        avatar_url: profile.avatarUrl,
        custom_attributes: profile.customAttributes,
        email: profile.email,
        identifier_hash: profile.identifierHash,
        name: profile.name,
      })
      if (sdkErrorGeneration !== previousSdkErrorGeneration) return false
      window.$chatwoot.toggleBubbleVisibility('hide')
      currentIdentifier = profile.identifier
      currentUserKey = userKey
      return true
    })().finally(() => {
      if (syncPromiseGeneration === generation && syncPromiseUserKey === userKey) {
        syncPromise = null
      }
    })

    return syncPromise
  }

  function refreshPlayerAttributes(userKey: string) {
    if (!hasConfig() || !canLoadChatwoot()) return Promise.resolve(false)
    const generation = identityGeneration
    if (attributesPromise && attributesGeneration === generation) return attributesPromise
    attributesGeneration = generation
    attributesPromise = updatePlayerAttributes(userKey).finally(() => {
      if (attributesGeneration === generation) attributesPromise = null
    })
    return attributesPromise
  }

  async function updatePlayerAttributes(userKey: string) {
    const identified = await syncPlayerIdentity(userKey)
    if (!identified) return false

    const generation = identityGeneration
    const expectedIdentifier = currentIdentifier
    const profile = await fetchProfile(userKey)
    if (!profile || !isCurrentIdentity(userKey, generation)) return false

    if (profile.identifier !== expectedIdentifier) {
      resetWidgetIdentity()
      return await syncPlayerIdentity(userKey)
    }

    await loadChatwoot()
    if (!window.$chatwoot || !isCurrentIdentity(userKey, generation)) return false

    window.$chatwoot.setCustomAttributes(profile.customAttributes)
    return true
  }

  function preloadForCurrentUser(userKey: string) {
    if (!hasConfig()) {
      warnMissingConfigOnce()
      return
    }
    if (!canLoadChatwoot()) return

    void syncPlayerIdentity(userKey).catch((error) => {
      console.warn('[chatwoot] preload error:', error)
    })
  }

  function scheduleProfileRefresh() {
    if (!authUserKey.value || document.hidden || route.path.startsWith('/play/')) return
    if (profileRefreshTimer !== null) window.clearTimeout(profileRefreshTimer)

    profileRefreshTimer = window.setTimeout(() => {
      profileRefreshTimer = null
      const userKey = authUserKey.value
      if (!userKey || document.hidden || route.path.startsWith('/play/')) return
      void refreshPlayerAttributes(userKey).catch(() => undefined)
    }, CHATWOOT_PROFILE_REFRESH_DELAY_MS)
  }

  window.addEventListener('chatwoot:on-message', (event) => {
    if (currentUserKey === authUserKey.value && currentIdentifier && !chatWindowOpen && isAgentMessage(event)) unreadCount.value += 1
  })
  window.addEventListener('chatwoot:error', (event) => {
    sdkErrorGeneration += 1
    currentIdentifier = ''
    currentUserKey = ''
    const detail = event instanceof CustomEvent ? event.detail : undefined
    console.error('[chatwoot] SDK error:', detail || event)
  })
  window.addEventListener('chatwoot:opened', () => {
    chatWindowOpen = true
    unreadCount.value = 0
  })
  window.addEventListener('chatwoot:closed', () => {
    chatWindowOpen = false
  })
  window.addEventListener(PAYMENT_RETURN_PLAYER_DATA_REFRESH_EVENT, scheduleProfileRefresh)
  window.addEventListener('phiboss:support-before-logout', resetWidgetIdentity)
  window.addEventListener('online', scheduleProfileRefresh)
  document.addEventListener('visibilitychange', scheduleProfileRefresh)
  watch(() => route.path.startsWith('/play/'), playing => {
    if (!playing) scheduleProfileRefresh()
  })
  const payoutOrders = usePayoutOrderList().payoutOrders
  watch(() => JSON.stringify(payoutOrders.value.map(order => [order.orderId, order.statusCode])), scheduleProfileRefresh)

  if (hasConfig() && canLoadChatwoot()) {
    void loadChatwoot().catch(() => undefined)
  }

  watch([authReady, authUserKey], ([ready, userKey], previousValues) => {
    if (!ready) return

    const previousUserKey = previousValues?.[1] || ''
    if (!userKey) {
      if (previousUserKey || currentUserKey || currentIdentifier) resetWidgetIdentity()
      return
    }

    if (previousUserKey && previousUserKey !== userKey) resetWidgetIdentity()
    preloadForCurrentUser(userKey)
  }, { immediate: true })

  return {
    provide: {
      hideSupportChat: () => {
        window.$chatwoot?.toggle('close')
        chatWindowOpen = false
      },
      openSupportChat: async () => {
        const userKey = authUserKey.value
        if (!authReady.value || !userKey || !user.value) {
          throw new Error('Please log in to contact support.')
        }
        if (!hasConfig()) {
          warnMissingConfigOnce()
          throw new Error('Support chat is not configured yet.')
        }
        if (!canLoadChatwoot()) throw new Error(CHATWOOT_INSECURE_URL_ERROR)

        if (resetFailed) resetWidgetIdentity()
        const identified = await syncPlayerIdentity(userKey)
        if (!identified || !window.$chatwoot || authUserKey.value !== userKey) {
          throw new Error('Unable to identify the current support account.')
        }

        window.$chatwoot.toggleBubbleVisibility('hide')
        window.$chatwoot.toggle('open')
        chatWindowOpen = true
        unreadCount.value = 0
      },
      refreshSupportProfile: async () => {
        const userKey = authUserKey.value
        if (!userKey) return
        await refreshPlayerAttributes(userKey)
      },
    },
  }
})
