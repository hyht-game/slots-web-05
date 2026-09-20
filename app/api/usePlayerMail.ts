import { isVisibleRewardType } from '~/constants/reward-types'
import type { HeaderWalletType } from '~/composables/useHeaderWallet'
import { REWARD_TYPE } from '~/constants/reward-types'
import { MAIL_ENABLED } from '~/constants/mail'
import { normalizeApiCurrencyAmount } from '~/lib/utils'

type MailStatus = 'read-claimed' | 'read-unclaimed' | 'unread-unclaimed'

interface MailCountsResponse {
  claimable?: number | string
  unread?: number | string
}

interface MailRewardResponse {
  num?: number | string
  type?: number | string
}

interface PlayerMailResponse {
  attachments?: MailRewardResponse[]
  claimable?: boolean
  claimed_at?: number | string
  content?: string
  end_at?: number | string
  mail_id?: number | string
  read_at?: number | string
  scope?: number | string
  sender_name?: string
  start_at?: number | string
  title?: string
}

interface MailCursorResponse {
  mail_id?: number | string
  start_at?: number | string
}

interface MailWalletResponse {
  deposit?: number | string
  gold?: number | string
}

interface MailSummaryData {
  counts?: MailCountsResponse
}

interface MailListData extends MailSummaryData {
  items?: PlayerMailResponse[]
  next_cursor?: MailCursorResponse | null
}

interface MailReadData extends MailSummaryData {
  mail?: PlayerMailResponse
}

interface MailClaimData extends MailSummaryData {
  mail_id?: number | string
  rewards?: MailRewardResponse[]
  wallet?: MailWalletResponse
}

interface MailClaimAllData extends MailSummaryData {
  mail_ids?: Array<number | string>
  rewards?: MailRewardResponse[]
  wallet?: MailWalletResponse
}

export interface PlayerMailCounts {
  claimable: number
  unread: number
}

export interface PlayerMailReward {
  num: number
  rawNum: number
  type: number
}

export interface PlayerMailClaimResult {
  mailIds: string[]
  rewards: PlayerMailReward[]
}

type PlayerMailClaimOrigin = Element | DOMRect | null | void

interface PlayerMailClaimOptions {
  onClaimed?: (result: PlayerMailClaimResult) => PlayerMailClaimOrigin | Promise<PlayerMailClaimOrigin>
  origin?: Element | DOMRect | null
  origins?: Partial<Record<HeaderWalletType, Element | DOMRect | { x: number; y: number } | null>>
}

export interface PlayerMail {
  attachments: PlayerMailReward[]
  claimable: boolean
  claimedAt: number
  content: string
  endAt: number
  hasAttachments: boolean
  id: string
  isClaimed: boolean
  isRead: boolean
  readAt: number
  scope: number
  senderName: string
  startAt: number
  status: MailStatus
  title: string
}

interface MailCursor {
  mailId: string
  startAt: number
}

interface ApplyMailWalletOptions {
  origin?: Element | DOMRect | { x: number; y: number } | null
  origins?: Partial<Record<HeaderWalletType, Element | DOMRect | { x: number; y: number } | null>>
  updatedAt: number
}

const claimRequestIds = new Map<string, string>()

function getNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(/,/g, ''))
    return Number.isFinite(parsed) ? parsed : 0
  }
  return 0
}

function getString(value: unknown) {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

function normalizeCounts(value?: MailCountsResponse): PlayerMailCounts {
  return {
    claimable: Math.max(0, Math.trunc(getNumber(value?.claimable))),
    unread: Math.max(0, Math.trunc(getNumber(value?.unread))),
  }
}

function normalizeReward(value: MailRewardResponse): PlayerMailReward {
  const type = Math.trunc(getNumber(value.type))
  const rawNum = getNumber(value.num)
  const shouldNormalize = type === REWARD_TYPE.GC || type === REWARD_TYPE.SC

  return {
    num: shouldNormalize ? normalizeApiCurrencyAmount(rawNum) : rawNum,
    rawNum,
    type,
  }
}

function aggregateRewards(rewards: PlayerMailReward[]) {
  const rewardsByType = new Map<number, PlayerMailReward>()

  rewards.forEach((reward) => {
    const current = rewardsByType.get(reward.type)
    rewardsByType.set(reward.type, current
      ? {
          ...current,
          num: current.num + reward.num,
          rawNum: current.rawNum + reward.rawNum,
        }
      : { ...reward })
  })

  return Array.from(rewardsByType.values())
}

function normalizeMail(value: PlayerMailResponse): PlayerMail {
  const attachments = Array.isArray(value.attachments) ? value.attachments.filter(reward => isVisibleRewardType(reward.type)).map(normalizeReward) : []
  const claimedAt = Math.max(0, getNumber(value.claimed_at))
  const readAt = Math.max(0, getNumber(value.read_at))
  const isClaimed = claimedAt > 0
  // Claiming a mail is a stronger state than reading it. This keeps the UI in the three supported states.
  const isRead = readAt > 0 || isClaimed
  const status: MailStatus = !isRead
    ? 'unread-unclaimed'
    : attachments.length > 0 && isClaimed
      ? 'read-claimed'
      : 'read-unclaimed'

  return {
    attachments,
    claimable: value.claimable === true && !isClaimed,
    claimedAt,
    content: getString(value.content),
    endAt: Math.max(0, getNumber(value.end_at)),
    hasAttachments: attachments.length > 0,
    id: getString(value.mail_id),
    isClaimed,
    isRead,
    readAt,
    scope: Math.trunc(getNumber(value.scope)),
    senderName: getString(value.sender_name),
    startAt: Math.max(0, getNumber(value.start_at)),
    status,
    title: getString(value.title) || 'Untitled mail',
  }
}

function normalizeCursor(value?: MailCursorResponse | null): MailCursor | null {
  if (!value) return null
  const mailId = getString(value.mail_id)
  const startAt = Math.max(0, getNumber(value.start_at))
  return mailId && startAt ? { mailId, startAt } : null
}

function createRequestId(action: string) {
  if (import.meta.client && window.crypto?.randomUUID) return window.crypto.randomUUID()
  return `${action}-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

export function usePlayerMail() {
  const { game } = useApiRequest()
  const { authUserKey, mergeAuthUserPatch } = useAuth()
  const { setWalletBalances } = useHeaderWallet()
  const isOpen = useState<boolean>('player-mail-modal-open', () => false)
  const selectedMailId = useState<string>('player-mail-selected-id', () => '')
  const mails = useState<PlayerMail[]>('player-mail-items', () => [])
  const counts = useState<PlayerMailCounts>('player-mail-counts', () => ({ claimable: 0, unread: 0 }))
  const nextCursor = useState<MailCursor | null>('player-mail-next-cursor', () => null)
  const loadedUserKey = useState<string>('player-mail-loaded-user-key', () => '')
  const listPending = useState<boolean>('player-mail-list-pending', () => false)
  const summaryPending = useState<boolean>('player-mail-summary-pending', () => false)
  const claimAllPending = useState<boolean>('player-mail-claim-all-pending', () => false)
  const deleteAllPending = useState<boolean>('player-mail-delete-all-pending', () => false)
  const pendingReadIds = useState<string[]>('player-mail-read-pending-ids', () => [])
  const pendingClaimIds = useState<string[]>('player-mail-claim-pending-ids', () => [])
  const listError = useState<string>('player-mail-list-error', () => '')

  const selectedMail = computed(() => mails.value.find(mail => mail.id === selectedMailId.value) || null)
  const hasNotification = computed(() => counts.value.unread > 0 || counts.value.claimable > 0)
  const safeDeletableMails = computed(() => mails.value.filter(mail => mail.isRead && (!mail.hasAttachments || mail.isClaimed)))

  function resetState(userKey = '') {
    isOpen.value = false
    mails.value = []
    counts.value = { claimable: 0, unread: 0 }
    nextCursor.value = null
    selectedMailId.value = ''
    loadedUserKey.value = userKey
    listPending.value = false
    summaryPending.value = false
    listError.value = ''
    pendingReadIds.value = []
    pendingClaimIds.value = []
    claimAllPending.value = false
    deleteAllPending.value = false
  }

  function ensureCurrentUser() {
    if (!MAIL_ENABLED) return ''
    const userKey = authUserKey.value
    if (loadedUserKey.value !== userKey) resetState(userKey)
    return userKey
  }

  function mergeMail(nextMail: PlayerMail) {
    const index = mails.value.findIndex(mail => mail.id === nextMail.id)
    if (index < 0) {
      mails.value = [nextMail, ...mails.value]
      return
    }

    const nextMails = mails.value.slice()
    nextMails[index] = nextMail
    mails.value = nextMails
  }

  function patchClaimedMail(mailId: string) {
    const claimedAt = Math.floor(Date.now() / 1000)
    mails.value = mails.value.map(mail => mail.id === mailId
      ? {
          ...mail,
          claimable: false,
          claimedAt,
          isClaimed: true,
          isRead: true,
          readAt: mail.readAt || claimedAt,
          status: 'read-claimed',
        }
      : mail)
  }

  async function applyMailWallet(wallet: MailWalletResponse | undefined, options: ApplyMailWalletOptions) {
    if (!wallet) return
    const gold = wallet.gold === undefined ? null : normalizeApiCurrencyAmount(getNumber(wallet.gold))
    const deposit = wallet.deposit === undefined ? null : normalizeApiCurrencyAmount(getNumber(wallet.deposit))
    const walletPatch: Partial<Record<HeaderWalletType, number>> = {}

    if (gold !== null) walletPatch.GC = gold
    if (deposit !== null) walletPatch.SC = deposit

    if (Object.keys(walletPatch).length) {
      await setWalletBalances(walletPatch, {
        animate: true,
        origin: options.origin,
        origins: options.origins,
        showOriginBase: false,
        updatedAt: options.updatedAt,
      })
    }

    mergeAuthUserPatch({
      ...(gold !== null ? { balance: gold } : {}),
      ...(deposit !== null ? { scBalance: deposit } : {}),
    })
  }

  async function refreshSummary(options: { silent?: boolean } = {}) {
    const requestUserKey = ensureCurrentUser()
    if (!requestUserKey || summaryPending.value) return counts.value

    summaryPending.value = true
    try {
      const response = await game.post<ApiEnvelope<MailSummaryData>, Record<string, never>>('/player/mail/summary', {}, { silent: options.silent })
      if (requestUserKey !== authUserKey.value) return counts.value
      counts.value = normalizeCounts(response.data?.counts)
      return counts.value
    } finally {
      summaryPending.value = false
    }
  }

  async function loadMails(options: { append?: boolean; silent?: boolean } = {}) {
    const requestUserKey = ensureCurrentUser()
    const append = options.append === true
    if (!requestUserKey || listPending.value || (append && !nextCursor.value)) return mails.value

    listPending.value = true
    listError.value = ''
    try {
      const body = append && nextCursor.value
        ? { page_size: 20, cursor: { start_at: String(nextCursor.value.startAt), mail_id: nextCursor.value.mailId } }
        : { page_size: 20 }
      const response = await game.post<ApiEnvelope<MailListData>, typeof body>('/player/mail/list', body, { silent: options.silent })
      if (requestUserKey !== authUserKey.value) return mails.value
      const nextItems = Array.isArray(response.data?.items)
        ? response.data.items.map(normalizeMail).filter(mail => Boolean(mail.id))
        : []

      if (append) {
        const existingIds = new Set(mails.value.map(mail => mail.id))
        mails.value = [...mails.value, ...nextItems.filter(mail => !existingIds.has(mail.id))]
      } else {
        mails.value = nextItems
      }
      nextCursor.value = normalizeCursor(response.data?.next_cursor)
      counts.value = normalizeCounts(response.data?.counts)
      return mails.value
    } catch (error) {
      listError.value = getApiErrorMessage(error, 'Unable to load mail.')
      throw error
    } finally {
      listPending.value = false
    }
  }

  async function markMailRead(mailId: string) {
    const requestUserKey = ensureCurrentUser()
    const mail = mails.value.find(item => item.id === mailId)
    if (!requestUserKey || !mail || mail.isRead || pendingReadIds.value.includes(mailId)) return mail || null

    pendingReadIds.value = [...pendingReadIds.value, mailId]
    try {
      const response = await game.post<ApiEnvelope<MailReadData>, { mail_id: string }>('/player/mail/read', { mail_id: mailId }, { silent: true })
      if (requestUserKey !== authUserKey.value) return null
      if (response.data?.mail) mergeMail(normalizeMail(response.data.mail))
      else {
        const readAt = Math.floor(Date.now() / 1000)
        mergeMail({ ...mail, isRead: true, readAt, status: 'read-unclaimed' })
      }
      counts.value = normalizeCounts(response.data?.counts)
      return mails.value.find(item => item.id === mailId) || null
    } finally {
      pendingReadIds.value = pendingReadIds.value.filter(id => id !== mailId)
    }
  }

  async function claimMail(mailId: string, options: PlayerMailClaimOptions = {}) {
    const requestUserKey = ensureCurrentUser()
    const mail = mails.value.find(item => item.id === mailId)
    if (!requestUserKey || !mail?.claimable || pendingClaimIds.value.includes(mailId)) return null

    const requestKey = `${requestUserKey}:single:${mailId}`
    const requestId = claimRequestIds.get(requestKey) || createRequestId('mail-claim')
    claimRequestIds.set(requestKey, requestId)
    pendingClaimIds.value = [...pendingClaimIds.value, mailId]
    const requestStartedAt = Date.now()

    try {
      const response = await game.post<ApiEnvelope<MailClaimData>, { mail_id: string; request_id: string }>(
        '/player/mail/attachment/claim',
        { mail_id: mailId, request_id: requestId },
      )
      if (requestUserKey !== authUserKey.value) return null
      const claimedMailId = getString(response.data?.mail_id) || mailId
      patchClaimedMail(claimedMailId)
      counts.value = normalizeCounts(response.data?.counts)
      const rewards = Array.isArray(response.data?.rewards)
        ? response.data.rewards.filter(reward => isVisibleRewardType(reward.type)).map(normalizeReward)
        : mail.attachments
      const result = {
        mailIds: [claimedMailId],
        rewards: aggregateRewards(rewards),
      } satisfies PlayerMailClaimResult
      const summaryOrigin = await options.onClaimed?.(result)
      await applyMailWallet(response.data?.wallet, {
        origin: summaryOrigin || options.origin,
        origins: options.origins,
        updatedAt: requestStartedAt,
      })
      claimRequestIds.delete(requestKey)
      return result
    } finally {
      pendingClaimIds.value = pendingClaimIds.value.filter(id => id !== mailId)
    }
  }

  async function claimAllMail(options: PlayerMailClaimOptions = {}) {
    const requestUserKey = ensureCurrentUser()
    if (!requestUserKey || claimAllPending.value || counts.value.claimable <= 0) return null

    const requestKey = `${requestUserKey}:all`
    const requestId = claimRequestIds.get(requestKey) || createRequestId('mail-claim-all')
    claimRequestIds.set(requestKey, requestId)
    claimAllPending.value = true
    const requestStartedAt = Date.now()
    const claimableMails = mails.value.filter(mail => mail.claimable)

    try {
      const response = await game.post<ApiEnvelope<MailClaimAllData>, { request_id: string }>(
        '/player/mail/attachments/claim-all',
        { request_id: requestId },
      )
      if (requestUserKey !== authUserKey.value) return null
      const claimedIds = Array.isArray(response.data?.mail_ids)
        ? response.data.mail_ids.map(getString).filter(Boolean)
        : claimableMails.map(mail => mail.id)
      claimedIds.forEach(patchClaimedMail)
      counts.value = normalizeCounts(response.data?.counts)
      const rewards = Array.isArray(response.data?.rewards)
        ? response.data.rewards.filter(reward => isVisibleRewardType(reward.type)).map(normalizeReward)
        : claimableMails.flatMap(mail => mail.attachments)
      const result = {
        mailIds: claimedIds,
        rewards: aggregateRewards(rewards),
      } satisfies PlayerMailClaimResult
      await loadMails({ silent: true }).catch(() => undefined)
      const summaryOrigin = await options.onClaimed?.(result)
      await applyMailWallet(response.data?.wallet, {
        origin: summaryOrigin || options.origin,
        origins: options.origins,
        updatedAt: requestStartedAt,
      })
      claimRequestIds.delete(requestKey)
      return result
    } finally {
      claimAllPending.value = false
    }
  }

  async function deleteMail(mailId: string, options: { silent?: boolean } = {}) {
    const requestUserKey = ensureCurrentUser()
    if (!requestUserKey) return false

    const response = await game.post<ApiEnvelope<MailSummaryData>, { mail_id: string }>(
      '/player/mail/delete',
      { mail_id: mailId },
      { silent: options.silent },
    )
    if (requestUserKey !== authUserKey.value) return false
    mails.value = mails.value.filter(mail => mail.id !== mailId)
    if (selectedMailId.value === mailId) selectedMailId.value = ''
    counts.value = normalizeCounts(response.data?.counts)
    return true
  }

  async function deleteAllSafeMail() {
    if (deleteAllPending.value || !safeDeletableMails.value.length) return 0
    deleteAllPending.value = true
    let deletedCount = 0

    try {
      for (const mail of safeDeletableMails.value) {
        try {
          if (await deleteMail(mail.id, { silent: true })) deletedCount += 1
        } catch {
          // Keep failed items in the list and continue deleting the remaining safe mail.
        }
      }
      await refreshSummary({ silent: true }).catch(() => undefined)
      return deletedCount
    } finally {
      deleteAllPending.value = false
    }
  }

  function openMailBox() {
    if (!ensureCurrentUser()) return
    selectedMailId.value = ''
    isOpen.value = true
  }

  function closeMailBox() {
    isOpen.value = false
    selectedMailId.value = ''
  }

  function openMailDetail(mailId: string) {
    selectedMailId.value = mailId
    void markMailRead(mailId).catch(() => undefined)
  }

  function closeMailDetail() {
    selectedMailId.value = ''
  }

  return {
    claimAllMail,
    claimAllPending,
    claimMail,
    closeMailBox,
    closeMailDetail,
    counts,
    deleteAllPending,
    deleteAllSafeMail,
    deleteMail,
    hasNotification,
    isOpen,
    listError,
    listPending,
    loadMails,
    mails,
    markMailRead,
    nextCursor,
    openMailBox,
    openMailDetail,
    pendingClaimIds,
    refreshSummary,
    resetState,
    safeDeletableMails,
    selectedMail,
    selectedMailId,
    summaryPending,
  }
}
