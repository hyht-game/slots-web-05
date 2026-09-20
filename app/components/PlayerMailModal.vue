<script setup lang="ts">
import { isVisibleRewardType } from '~/constants/reward-types'
import type { PlayerMail, PlayerMailClaimResult, PlayerMailReward } from '~/api/usePlayerMail'
import type { HeaderWalletType } from '~/composables/useHeaderWallet'
import { REWARD_TYPE } from '~/constants/reward-types'

const {
  claimAllMail,
  claimAllPending,
  claimMail,
  closeMailBox,
  closeMailDetail,
  counts,
  deleteMail,
  deleteAllPending,
  deleteAllSafeMail,
  isOpen,
  listError,
  listPending,
  loadMails,
  mails,
  nextCursor,
  openMailDetail,
  pendingClaimIds,
  safeDeletableMails,
  selectedMail,
} = usePlayerMail()
const { setPageScrollLocked } = usePageScrollLock()
const { toast } = useToast()
const claimedRewardSummary = ref<PlayerMailReward[]>([])
const panelRef = ref<HTMLElement | null>(null)
const claimedRewardsElement = ref<HTMLElement | null>(null)
const mailRewardsElement = ref<HTMLElement | null>(null)
const mailOrderIds = ref<string[]>([])

const orderedSelectedRewards = computed(() => selectedMail.value
  ? orderRewards(selectedMail.value.attachments)
  : [])
const orderedClaimedRewards = computed(() => orderRewards(claimedRewardSummary.value))
const orderedMails = computed(() => {
  const mailsById = new Map(mails.value.map(mail => [mail.id, mail]))
  const ordered = mailOrderIds.value
    .map(mailId => mailsById.get(mailId))
    .filter((mail): mail is PlayerMail => Boolean(mail))
  const orderedIds = new Set(mailOrderIds.value)

  // Newly loaded pages are appended without disturbing the order captured when the modal opened.
  return [...ordered, ...mails.value.filter(mail => !orderedIds.has(mail.id))]
})
const showClaimedRewardSummary = computed(() => orderedClaimedRewards.value.length > 0)

function getMailSortRank(mail: PlayerMail) {
  if (!mail.isRead) return 0
  if (mail.hasAttachments && !mail.isClaimed) return 1
  return 2
}

function isMailDone(mail: PlayerMail) {
  return mail.isRead && (!mail.hasAttachments || mail.isClaimed)
}

function captureMailOrder() {
  mailOrderIds.value = mails.value
    .map((mail, index) => ({ index, mail }))
    .sort((left, right) => getMailSortRank(left.mail) - getMailSortRank(right.mail) || left.index - right.index)
    .map(item => item.mail.id)
}

function orderRewards(rewards: PlayerMailReward[]) {
  const order = [REWARD_TYPE.SC, REWARD_TYPE.GC]
  return rewards.filter(reward => isVisibleRewardType(reward.type)).sort((left, right) => {
    const leftIndex = order.indexOf(left.type as typeof order[number])
    const rightIndex = order.indexOf(right.type as typeof order[number])
    return (leftIndex < 0 ? order.length : leftIndex) - (rightIndex < 0 ? order.length : rightIndex)
  })
}

function getMailImage(mail: PlayerMail) {
  if (mail.hasAttachments) {
    if (mail.isClaimed) return selectedMail.value?.id === mail.id ? '/images/email/gift-claimed-active.webp' : '/images/email/gift-claimed.webp'
    return selectedMail.value?.id === mail.id ? '/images/email/gift-unclaimed-active.webp' : '/images/email/gift-unclaimed.webp'
  }
  if (mail.isRead) return selectedMail.value?.id === mail.id ? '/images/email/read-active.webp' : '/images/email/read.webp'
  return selectedMail.value?.id === mail.id ? '/images/email/unread-active.webp' : '/images/email/unread.webp'
}

function getRewardIcon(type: number) {
  if (type === REWARD_TYPE.SC) return '/icons/icon-sc.webp'
  if (type === REWARD_TYPE.GC) return '/icons/icon-gc.webp'
  return ''
}

function formatRewardAmount(value: number) {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value)
}

function formatCompactRewardAmount(value: number) {
  const absoluteValue = Math.abs(value)
  const units = absoluteValue >= 1_000_000
    ? { divisor: 1_000_000, suffix: 'M' }
    : absoluteValue >= 1_000
      ? { divisor: 1_000, suffix: 'K' }
      : null

  if (!units) return formatRewardAmount(value)

  return `${new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(value / units.divisor)}${units.suffix}`
}

function getRewardAmountClass(value: number) {
  const length = formatCompactRewardAmount(value).length
  if (length >= 11) return 'mail-reward__amount--very-long'
  if (length >= 8) return 'mail-reward__amount--long'
  return ''
}

function formatMailDate(timestamp: number) {
  if (!timestamp) return ''
  return new Intl.DateTimeFormat('en-CA', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(timestamp * 1000)).replaceAll('-', '.')
}

function formatMailDetailDate(timestamp: number) {
  if (!timestamp) return ''
  return new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
    minute: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(timestamp * 1000)).toUpperCase()
}

function formatExpiry(timestamp: number) {
  if (!timestamp) return ''
  const remainingMs = timestamp * 1000 - Date.now()
  if (remainingMs <= 0) return 'EXPIRED'
  const days = Math.ceil(remainingMs / 86_400_000)
  if (days <= 1) {
    const hours = Math.max(1, Math.ceil(remainingMs / 3_600_000))
    return `${hours}H LEFT`
  }
  return `${days} ${days === 1 ? 'DAY' : 'DAYS'} LEFT`
}

function isClaimPending(mailId: string) {
  return pendingClaimIds.value.includes(mailId)
}

async function presentClaimedRewards(result: PlayerMailClaimResult) {
  claimedRewardSummary.value = orderRewards(result.rewards)
  await nextTick()
  return claimedRewardsElement.value
}

function getRewardOrigins(container: HTMLElement | null) {
  const origins: Partial<Record<HeaderWalletType, DOMRect>> = {}
  const rewardTypes: Array<[HeaderWalletType, number]> = [
    ['SC', REWARD_TYPE.SC],
    ['GC', REWARD_TYPE.GC],
  ]

  rewardTypes.forEach(([walletType, rewardType]) => {
    const icon = container?.querySelector<HTMLElement>(
      `[data-mail-reward-type="${rewardType}"] .mail-reward__icon`,
    )
    if (icon) origins[walletType] = icon.getBoundingClientRect()
  })

  return origins
}

function getMailRewardOrigins() {
  return getRewardOrigins(mailRewardsElement.value)
}

async function handleClaimMail(event: MouseEvent, mail: PlayerMail) {
  const origin = event.currentTarget instanceof Element ? event.currentTarget : null
  const origins = getMailRewardOrigins()
  try {
    await claimMail(mail.id, { origin, origins })
  } catch {
    // The shared API layer already displays the backend error.
  }
}

async function handleClaimAll(event: MouseEvent) {
  const origin = event.currentTarget instanceof Element ? event.currentTarget : null
  const origins: Partial<Record<HeaderWalletType, DOMRect>> = {}
  try {
    await claimAllMail({
      origin,
      origins,
      onClaimed: async (result) => {
        const summaryOrigin = await presentClaimedRewards(result)
        Object.assign(origins, getRewardOrigins(claimedRewardsElement.value))
        return summaryOrigin
      },
    })
  } catch {
    // The shared API layer already displays the backend error.
  }
}

function closeClaimedRewardSummary() {
  claimedRewardSummary.value = []
}

async function handleDeleteAll() {
  const deletedCount = await deleteAllSafeMail()
  if (deletedCount > 0) {
    toast(`${deletedCount} ${deletedCount === 1 ? 'mail' : 'mails'} deleted.`, 'success')
  } else if (!safeDeletableMails.value.length) {
    toast('Read or claim mail rewards before deleting.', 'info')
  } else {
    toast('Unable to delete mail right now.', 'error')
  }
}

async function handleDeleteSelected() {
  const mail = selectedMail.value
  if (!mail || !mail.isRead || (mail.hasAttachments && !mail.isClaimed)) {
    toast('Read or claim mail rewards before deleting.', 'info')
    return
  }
  try {
    await deleteMail(mail.id)
  } catch {
    // The shared API layer already displays the backend error.
  }
}

// 关闭顺序与视觉层级一致：奖励汇总 → 邮件详情 → 邮件列表。
function closeTopLayer() {
  if (showClaimedRewardSummary.value) {
    closeClaimedRewardSummary()
    return
  }
  if (selectedMail.value) {
    closeMailDetail()
    return
  }
  closeMailBox()
}

watch(isOpen, async (open) => {
  if (!import.meta.client) return
  setPageScrollLocked(open)
  if (!open) {
    closeClaimedRewardSummary()
    return
  }
  await loadMails({ silent: true }).catch(() => undefined)
  if (!isOpen.value) return
  captureMailOrder()
  const firstMail = orderedMails.value[0]
  if (window.innerWidth >= 1001 && firstMail) openMailDetail(firstMail.id)
})

onUnmounted(() => {
  setPageScrollLocked(false)
})

// Esc、焦点陷阱与浏览器返回键统一处理。
useModalLayer({
  isOpen: () => isOpen.value,
  panel: panelRef,
  onClose: closeTopLayer,
  focusOnOpen: false,
})
</script>

<template>
  <Teleport to="body">
    <Transition name="app-modal" appear>
      <div v-if="isOpen" class="mail-modal__backdrop" @click.self="closeMailBox">
        <section ref="panelRef" class="mail-modal app-modal-motion" role="dialog" aria-modal="true" aria-labelledby="mail-modal-title" @click.stop>
          <header class="mail-modal__header">
            <button v-if="selectedMail" type="button" class="mail-modal__icon-button mail-modal__back" aria-label="Back to email list" @click="closeMailDetail">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
            </button>
            <h2 id="mail-modal-title">Email</h2>
            <button type="button" class="mail-modal__icon-button mail-modal__close" aria-label="Close email" @click="closeMailBox">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
            </button>
          </header>

          <div class="mail-modal__body" :class="{ 'mail-modal__body--detail': selectedMail }">
            <aside class="mail-list-panel">
              <div class="mail-list-frame">
                <div class="mail-list" aria-live="polite">
                  <div v-if="listPending && !mails.length" class="mail-list__loading"><span class="mail-spinner" /></div>
                  <div v-else-if="listError && !mails.length" class="mail-list__empty">
                    <strong>Email is unavailable</strong><span>{{ listError }}</span>
                    <button type="button" @click="loadMails({ silent: true })">TRY AGAIN</button>
                  </div>
                  <div v-else-if="!mails.length" class="mail-list__empty">
                    <img src="/images/email/readed.svg" alt=""><strong>Your mailbox is empty</strong>
                    <span>New messages and rewards will appear here.</span>
                  </div>
                  <template v-else>
                    <button
                      v-for="mail in orderedMails"
                      :key="mail.id"
                      type="button"
                      class="mail-row"
                      :class="{
                        'mail-row--active': selectedMail?.id === mail.id,
                        'mail-row--muted': isMailDone(mail),
                      }"
                      @click="openMailDetail(mail.id)"
                    >
                      <img
                        :src="getMailImage(mail)"
                        alt=""
                        class="mail-row__icon"
                        :class="{
                          'mail-row__icon--done': isMailDone(mail),
                          'mail-row__icon--claimed': mail.hasAttachments && mail.isClaimed,
                        }"
                      >
                      <span class="mail-row__content">
                        <strong>{{ mail.title }}</strong>
                        <time :datetime="new Date(mail.startAt * 1000).toISOString()">{{ formatMailDate(mail.startAt) }}</time>
                      </span>
                      <span class="mail-row__expiry" :class="{ 'mail-row__expiry--done': isMailDone(mail) }">{{ isMailDone(mail) ? 'DONE' : formatExpiry(mail.endAt) }}</span>
                      <span v-if="!mail.isRead" class="mail-row__dot" aria-label="Unread email" />
                    </button>
                    <button v-if="nextCursor" type="button" class="mail-list__more" :disabled="listPending" @click="loadMails({ append: true, silent: true })">
                      {{ listPending ? 'LOADING...' : 'LOAD MORE' }}
                    </button>
                  </template>
                </div>
              </div>
              <footer class="mail-list-actions">
                <button type="button" class="mail-action mail-action--claim" :disabled="claimAllPending || counts.claimable <= 0" @click="handleClaimAll">
                  <span v-if="claimAllPending" class="mail-spinner" /><span v-else><span class="mail-copy-desktop">CLAIM ALL</span><span class="mail-copy-mobile">CLAIM</span></span>
                </button>
                <button type="button" class="mail-action mail-action--delete" :disabled="deleteAllPending || !safeDeletableMails.length" @click="handleDeleteAll">
                  <img src="/images/email/delete.svg" alt=""><span>{{ deleteAllPending ? 'DELETING...' : 'DELETE ALL' }}</span>
                </button>
              </footer>
            </aside>

            <article v-if="selectedMail" class="mail-detail">
              <div class="mail-detail__heading">
                <div class="mail-detail__heading-main">
                  <div class="mail-detail__meta">
                  <span class="mail-detail__category">{{ selectedMail.hasAttachments ? 'EVENT REWARD' : 'SYSTEM NOTICE' }}</span>
                    <time :datetime="new Date(selectedMail.startAt * 1000).toISOString()">{{ formatMailDetailDate(selectedMail.startAt) }}</time>
                  </div>
                  <h3>{{ selectedMail.title }}</h3>
                </div>
              </div>
              <div class="mail-detail__scroll">
                <p class="mail-detail__content">{{ selectedMail.content }}</p>
              </div>
              <div v-if="selectedMail.hasAttachments" class="mail-detail__rewards">
                <h4><img src="/images/email/gift.svg" alt="">ATTACHED REWARDS</h4>
                <div ref="mailRewardsElement" class="mail-rewards">
                  <div
                    v-for="reward in orderedSelectedRewards"
                    :key="`${selectedMail.id}-${reward.type}`"
                    class="mail-reward"
                    :class="{ 'mail-reward--claimed': selectedMail.isClaimed }"
                    :data-mail-reward-type="reward.type"
                  >
                    <img v-if="getRewardIcon(reward.type)" :src="getRewardIcon(reward.type)" alt="" class="mail-reward__icon">
                    <span v-else class="mail-reward__fallback">?</span>
                    <strong :class="getRewardAmountClass(reward.num)" :title="`x${formatRewardAmount(reward.num)}`">x{{ formatCompactRewardAmount(reward.num) }}</strong>
                    <span v-if="selectedMail.isClaimed" class="mail-reward__claimed-overlay" aria-label="Claimed reward">
                      <img src="/images/promos/checkIn/checked.svg" alt="" class="mail-reward__claimed-check">
                      <span>CLAIMED</span>
                    </span>
                  </div>
                </div>
              </div>
              <footer v-if="selectedMail.hasAttachments" class="mail-detail__actions">
                <button type="button" class="mail-action mail-action--claim" :disabled="!selectedMail.claimable || isClaimPending(selectedMail.id)" @click="handleClaimMail($event, selectedMail)">
                  <span v-if="isClaimPending(selectedMail.id)" class="mail-spinner" />
                  <span v-else>{{ selectedMail.isClaimed ? 'CLAIMED' : selectedMail.claimable ? 'CLAIM' : 'UNAVAILABLE' }}</span>
                </button>
                <button type="button" class="mail-action mail-action--delete mail-detail__delete" :disabled="!selectedMail.isRead || (selectedMail.hasAttachments && !selectedMail.isClaimed)" @click="handleDeleteSelected">
                  <img src="/images/email/delete.svg" alt=""><span>DELETE</span>
                </button>
              </footer>
            </article>
            <div v-else class="mail-detail mail-detail--empty"><span>Select an email to view its details.</span></div>
          </div>

          <Transition name="mail-claim-summary">
            <div v-if="showClaimedRewardSummary" class="mail-claim-summary" role="alertdialog" aria-modal="true" aria-labelledby="mail-claim-title">
              <div class="mail-claim-summary__panel">
                <header><h3 id="mail-claim-title">Get Rewarded</h3><button type="button" aria-label="Close reward summary" @click="closeClaimedRewardSummary"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17" /></svg></button></header>
                <div class="mail-claim-summary__content">
                  <div ref="claimedRewardsElement" class="mail-claim-summary__rewards">
                    <div v-for="reward in orderedClaimedRewards" :key="`claimed-${reward.type}`" class="mail-reward" :data-mail-reward-type="reward.type">
                      <img v-if="getRewardIcon(reward.type)" :src="getRewardIcon(reward.type)" alt="" class="mail-reward__icon"><span v-else class="mail-reward__fallback">?</span>
                      <strong :class="getRewardAmountClass(reward.num)" :title="`x${formatRewardAmount(reward.num)}`">x{{ formatCompactRewardAmount(reward.num) }}</strong>
                    </div>
                  </div>
                  <button type="button" class="mail-claim-summary__confirm" @click="closeClaimedRewardSummary">DONE</button>
                </div>
              </div>
            </div>
          </Transition>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.mail-modal__backdrop {
  position: fixed;
  inset: 0;
  z-index: 170;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.64);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.mail-modal {
  position: relative;
  display: flex;
  width: min(clamp(574px, 38vw, 720px), calc(100vw - 32px));
  height: min(clamp(628px, 72dvh, 760px), calc(100dvh - 32px));
  min-height: 420px;
  overflow: hidden;
  flex-direction: column;
  border: 1px solid rgba(174, 182, 199, 0.32);
  border-radius: 18px;
  background: #171b22;
  color: #f8f9fc;
  box-shadow: 0 30px 86px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.04);
}

.mail-modal__header {
  position: relative;
  display: flex;
  height: 72px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-bottom: 1px solid rgba(255, 255, 255, 0.04);
}

.mail-modal__header h2 {
  margin: 0;
  font-family: var(--font-heading);
  font-size: 28px;
  font-weight: 850;
  line-height: 1;
}

.mail-modal__icon-button {
  position: absolute;
  z-index: 2;
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: #fff;
  transition: background 160ms ease, transform 160ms ease;
}

@media (hover: hover) and (pointer: fine) {
  .mail-modal__icon-button:hover { filter: brightness(1.12); }
}
.mail-modal__back { left: 12px; }
.mail-modal__close { right: 12px; }
.mail-modal__back svg { width: 26px; height: 26px; }
.mail-modal__close img { width: 22px; height: 22px; }

.mail-list {
  display: flex;
  min-height: 0;
  overflow-y: auto;
  flex: 1;
  flex-direction: column;
  gap: 10px;
  padding: 18px;
  scrollbar-width: none;
}

.mail-list::-webkit-scrollbar { display: none; }

.mail-row {
  position: relative;
  display: grid;
  min-height: 84px;
  flex: none;
  grid-template-columns: 64px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 12px 18px 12px 12px;
  border: 1px solid transparent;
  border-radius: 8px;
  color: #fff;
  text-align: left;
  transition: border-color 160ms ease, background 160ms ease, transform 160ms ease;
}

.mail-row--unread { background: rgba(34, 37, 45, 1); }
.mail-row--read { background: #13171e; }
.mail-row:hover { border-color: rgba(183, 125, 255, 0.34); transform: translateY(-1px); }

.mail-row__art {
  position: relative;
  display: grid;
  width: 64px;
  height: 58px;
  place-items: center;
}

.mail-row__envelope {
  width: 56px;
  height: 47px;
  object-fit: contain;
}

.mail-row__gift {
  position: absolute;
  right: -1px;
  bottom: 0;
  width: 28px;
  height: 30px;
  object-fit: contain;
  filter: drop-shadow(0 2px 5px rgba(0, 0, 0, 0.4));
}

.mail-row__gift--claimed,
.mail-row--muted .mail-row__gift {
  filter: grayscale(1) drop-shadow(0 2px 5px rgba(0, 0, 0, 0.28));
  opacity: 0.5;
}

.mail-row--muted .mail-row__envelope {
  filter: grayscale(1);
  opacity: 0.5;
}

.mail-row--muted .mail-row__content,
.mail-row--muted .mail-row__expiry {
  opacity: 0.5;
}

.mail-row__content {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 11px;
}

.mail-row__content strong {
  overflow: hidden;
  font-size: 14px;
  font-weight: 800;
  line-height: 1.15;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mail-row__meta {
  display: flex;
  min-width: 0;
  color: rgba(255, 255, 255, 0.42);
  font-size: 12px;
  font-weight: 650;
  line-height: 1;
}

.mail-row__meta time { flex: none; }

.mail-row__expiry {
  align-self: end;
  margin-bottom: 7px;
  color: rgba(255, 255, 255, 0.42);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}

.mail-row__expiry--done {
  color: rgba(122, 143, 189, 0.62);
}

.mail-row__dot {
  position: absolute;
  top: 22px;
  right: 17px;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: #ff383f;
  box-shadow: 0 0 0 3px rgba(255, 56, 63, 0.08);
}

.mail-list__loading {
  display: grid;
  min-height: 100%;
  flex: 1;
  place-items: center;
}

.mail-list__loading-spinner {
  width: 30px;
  height: 30px;
  color: #bd5cff;
}

.mail-list__empty {
  display: flex;
  min-height: 100%;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 8px;
  color: rgba(255, 255, 255, 0.48);
  text-align: center;
}

.mail-list__empty img { width: 84px; height: 70px; object-fit: contain; opacity: 0.55; }
.mail-list__empty strong { color: rgba(255, 255, 255, 0.84); font-size: 17px; }
.mail-list__empty span { max-width: 280px; font-size: 13px; }
.mail-list__empty button,
.mail-list__more {
  min-height: 36px;
  margin-top: 8px;
  padding: 0 18px;
  border: 1px solid rgba(183, 125, 255, 0.32);
  border-radius: 8px;
  background: rgba(164, 31, 253, 0.12);
  color: #e3bdff;
  font-size: 13px;
  font-weight: 800;
}
.mail-list__more { align-self: center; flex: none; }

.mail-modal__footer {
  position: relative;
  z-index: 2;
  display: grid;
  flex: none;
  grid-template-columns: repeat(2, minmax(0, 200px));
  justify-content: center;
  gap: 16px;
  padding: 18px 24px 22px;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
  background: #171b22;
  box-shadow: 0 -14px 28px rgba(6, 8, 12, 0.42);
}

.mail-modal__footer::before,
.mail-detail__footer--scrollable::before {
  position: absolute;
  right: 0;
  bottom: 100%;
  left: 0;
  height: 18px;
  background: linear-gradient(180deg, rgba(23, 27, 34, 0), rgba(23, 27, 34, 0.78));
  content: '';
  pointer-events: none;
}

.mail-action,
.mail-detail__claim {
  display: inline-flex;
  min-height: 54px;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 9px;
  font-size: 16px;
  font-weight: 850;
  transition: filter 160ms ease, opacity 160ms ease, transform 160ms ease;
}

.mail-action {
  width: 100%;
  min-height: 46px;
  font-size: 14px;
}

.mail-claim-summary {
  position: absolute;
  z-index: 10;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(10, 12, 17, 0.46);
  backdrop-filter: blur(7px);
  -webkit-backdrop-filter: blur(7px);
}

.mail-claim-summary__content {
  display: flex;
  width: 100%;
  align-items: center;
  flex-direction: column;
  gap: 68px;
}

.mail-claim-summary__rewards {
  display: flex;
  max-width: 100%;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 22px;
}

.mail-claim-summary__reward {
  display: flex;
  width: 108px;
  min-height: 112px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 12px;
  border: 1px solid rgba(255, 255, 255, 0.88);
  border-radius: 10px;
  background: rgba(35, 39, 48, 0.82);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 8px 24px rgba(0, 0, 0, 0.22);
}

.mail-claim-summary__reward img,
.mail-claim-summary__reward .mail-reward__fallback {
  width: 42px;
  height: 42px;
  object-fit: contain;
}

.mail-claim-summary__reward strong {
  color: #fff;
  font-size: 17px;
  font-weight: 850;
  line-height: 1;
  white-space: nowrap;
}

.mail-claim-summary__confirm {
  width: min(360px, 76%);
  min-height: 56px;
  border: 0;
  border-radius: 10px;
  background: linear-gradient(180deg, #bd1cff 0%, #9417f4 100%);
  color: #fff;
  font-size: 16px;
  font-weight: 850;
  transition: filter 160ms ease, transform 160ms ease;
}

.mail-claim-summary__confirm:hover {
  filter: brightness(1.08);
  transform: translateY(-1px);
}

.mail-claim-summary-enter-active,
.mail-claim-summary-leave-active { transition: opacity 180ms ease; }
.mail-claim-summary-enter-active .mail-claim-summary__content,
.mail-claim-summary-leave-active .mail-claim-summary__content { transition: transform 220ms ease, opacity 180ms ease; }
.mail-claim-summary-enter-from,
.mail-claim-summary-leave-to { opacity: 0; }
.mail-claim-summary-enter-from .mail-claim-summary__content,
.mail-claim-summary-leave-to .mail-claim-summary__content { opacity: 0; transform: translateY(10px) scale(0.96); }

.mail-action:not(:disabled):hover,
.mail-detail__claim:not(:disabled):hover { filter: brightness(1.08); transform: translateY(-1px); }
.mail-action:disabled,
.mail-detail__claim:disabled { cursor: not-allowed; opacity: 0.42; }
.mail-action--delete { background: #f8f8fb; color: #12141a; }
.mail-action--claim,
.mail-detail__claim { background: linear-gradient(180deg, #bd1cff 0%, #9417f4 100%); color: #fff; }

.mail-detail {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
}

.mail-detail__scroll {
  min-height: 0;
  overflow-y: auto;
  flex: 1;
  padding: 18px 24px 16px;
  scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
  scrollbar-width: thin;
}

.mail-detail__scroll::-webkit-scrollbar {
  width: 6px;
}

.mail-detail__scroll::-webkit-scrollbar-track {
  background: transparent;
}

.mail-detail__scroll::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.2);
}

.mail-detail__scroll::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.34);
}

.mail-detail__footer {
  position: relative;
  z-index: 2;
  display: flex;
  flex: none;
  align-items: center;
  flex-direction: column;
  gap: 18px;
  padding: 10px 24px 22px;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
  background: #171b22;
}

.mail-detail__footer--scrollable {
  box-shadow: 0 -14px 28px rgba(6, 8, 12, 0.42);
}

.mail-detail__heading {
  position: relative;
  z-index: 2;
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 8px;
  padding: 20px 24px 0;
  background: #171b22;
}

.mail-detail__heading--scrollable {
  box-shadow: 0 14px 28px rgba(6, 8, 12, 0.42);
}

.mail-detail__heading--scrollable::after {
  position: absolute;
  top: 100%;
  right: 0;
  left: 0;
  height: 18px;
  background: linear-gradient(180deg, rgba(23, 27, 34, 0.78), rgba(23, 27, 34, 0));
  content: '';
  pointer-events: none;
}

.mail-detail__heading h3 {
  margin: 0;
  color: #f8f9fc;
  font-family: var(--font-heading);
  font-size: 28px;
  font-weight: 850;
  line-height: 1.2;
  overflow-wrap: anywhere;
}
.mail-detail__heading span { color: rgba(255, 255, 255, 0.42); font-size: 12px; font-weight: 650; }

.mail-detail__content {
  margin: 0;
  color: rgba(255, 255, 255, 0.9);
  font-size: 14px;
  font-weight: 450;
  line-height: 1.95;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.mail-rewards {
  display: flex;
  align-items: stretch;
  justify-content: center;
  flex-wrap: wrap;
  gap: 16px;
}

.mail-reward {
  position: relative;
  display: flex;
  width: 90px;
  height: 90px;
  min-height: 90px;
  box-sizing: border-box;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 10px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 1);
  border-radius: 8px;
  background: transparent;
}

.mail-reward img,
.mail-reward__fallback { width: 40px; height: 40px; }
.mail-reward img { object-fit: contain; }
.mail-reward__fallback {
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: #454b58;
  color: #fff;
  font-size: 20px;
  font-weight: 900;
}
.mail-reward strong {
  color: #fff;
  font-family: "InterLocal", "Inter", sans-serif;
  font-size: 16px;
  font-weight: 850;
  line-height: 1;
  white-space: nowrap;
}

.mail-reward__claimed-overlay {
  position: absolute;
  z-index: 2;
  inset: 0;
  display: grid;
  place-items: center;
  border-radius: inherit;
  background: rgba(8, 10, 14, 0.66);
  backdrop-filter: blur(1.5px);
  -webkit-backdrop-filter: blur(1.5px);
}

.mail-reward .mail-reward__claimed-check {
  width: 40px;
  height: 40px;
  object-fit: contain;
  filter: drop-shadow(0 0 8px rgba(44, 255, 34, 0.28));
}

.mail-detail__claim {
  display: flex;
  width: min(306px, 100%);
  margin: 0 auto;
}

.mail-spinner {
  display: inline-block;
  width: 20px;
  height: 20px;
  border: 2px solid rgba(255, 255, 255, 0.35);
  border-top-color: currentColor;
  border-radius: 50%;
  animation: mail-spin 0.7s linear infinite;
}

@keyframes mail-spin { to { transform: rotate(360deg); } }
@media (max-width: 1000px) {
  .mail-modal__backdrop { align-items: flex-end; padding: 8px; }
  .mail-modal {
    width: 100%;
    height: min(720px, calc(100dvh - 16px));
    min-height: 0;
    border-radius: 16px;
  }
  .mail-modal__header { height: 60px; }
  .mail-modal__header h2 { font-size: 23px; }
  .mail-list { gap: 8px; padding: 12px; }
  .mail-row {
    min-height: 76px;
    grid-template-columns: 52px minmax(0, 1fr);
    gap: 10px;
    padding: 10px 14px 10px 9px;
  }
  .mail-row__art { width: 52px; height: 50px; }
  .mail-row__envelope { width: 48px; height: 40px; }
  .mail-row__gift { right: -2px; width: 24px; height: 26px; }
  .mail-row__content { gap: 10px; }
  .mail-row__content strong { padding-right: 20px; font-size: 13px; }
  .mail-row__meta { font-size: 10px; }
  .mail-row__expiry { position: absolute; right: 13px; bottom: 10px; margin: 0; font-size: 10px; }
  .mail-row__dot { top: 14px; right: 13px; width: 9px; height: 9px; }
  .mail-modal__footer {
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    padding: 14px 12px calc(14px + env(safe-area-inset-bottom));
  }
  .mail-action { min-height: 42px; font-size: 12px; }
  .mail-detail__heading { padding: 16px 18px 0; }
  .mail-detail__scroll { padding: 14px 18px 12px; }
  .mail-detail__footer { gap: 12px; padding: 8px 18px calc(16px + env(safe-area-inset-bottom)); }
  .mail-detail__heading h3 { font-size: 23px; }
  .mail-detail__content { font-size: 13px; line-height: 1.75; }
  .mail-rewards { gap: 10px; }
  .mail-reward { width: 86px; height: 88px; min-height: 88px; gap: 8px; }
  .mail-reward img,
  .mail-reward__fallback { width: 34px; height: 34px; }
  .mail-reward strong { font-size: 14px; }
  .mail-reward .mail-reward__claimed-check { width: 32px; height: 32px; }
  .mail-detail__claim { min-height: 50px; }
  .mail-claim-summary { padding: 18px; }
  .mail-claim-summary__content { gap: 46px; }
  .mail-claim-summary__rewards { gap: 10px; }
  .mail-claim-summary__reward { width: 88px; min-height: 92px; gap: 9px; }
  .mail-claim-summary__reward img,
  .mail-claim-summary__reward .mail-reward__fallback { width: 34px; height: 34px; }
  .mail-claim-summary__reward strong { font-size: 14px; }
  .mail-claim-summary__confirm { width: min(260px, 82%); min-height: 46px; font-size: 14px; }
}

@media (prefers-reduced-motion: reduce) {
  .mail-spinner { animation-duration: 1ms; }
  .mail-row,
  .mail-action,
  .mail-detail__claim,
  .mail-claim-summary,
  .mail-claim-summary__content,
  .mail-claim-summary__confirm,
  .mail-modal__icon-button { transition-duration: 1ms; }
}

/* PhiBoss email surface */
.mail-copy-mobile { display: none; }

.mail-modal__backdrop {
  z-index: 170;
  padding: clamp(18px, 3vw, 48px);
  background: rgba(2, 4, 14, 0.7);
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
}

.mail-modal {
  width: min(1600px, calc(100vw - clamp(36px, 8vw, 120px)));
  height: min(895px, calc(100dvh - clamp(36px, 10vh, 100px)));
  min-height: 560px;
  border: 1.2px solid transparent;
  border-radius: 24px;
  background:
    linear-gradient(0deg, rgba(4, 11, 24, 0.8), rgba(4, 11, 24, 0.8)),
    linear-gradient(90deg, rgba(11, 35, 53, 0.24) 0%, rgba(36, 14, 47, 0.22) 100%);
  -webkit-backdrop-filter: blur(24px);
  backdrop-filter: blur(24px);
  box-shadow: 0 8px 30px 0 rgba(108, 53, 255, 0.26);
}

.mail-modal::before {
  content: '';
  position: absolute;
  z-index: 4;
  inset: 0;
  padding: 1.2px;
  border-radius: inherit;
  background: linear-gradient(90deg, rgba(31, 230, 242, 0.74) 0%, rgba(235, 58, 222, 0.58) 100%);
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  pointer-events: none;
}

.mail-modal__header {
  height: 92px;
  justify-content: flex-start;
  border-bottom: 0;
  padding: 0 30px;
  background: linear-gradient(90deg, rgba(11, 227, 239, 0.08) 0%, rgba(216, 50, 232, 0.08) 100%);
}

.mail-modal__header::after {
  content: '';
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(34, 231, 245, 0.56) 0%, rgba(241, 61, 223, 0.48) 100%);
  pointer-events: none;
}

.mail-modal__header h2 {
  font-size: clamp(24px, 1.6vw, 32px);
  font-weight: 800;
  letter-spacing: 0;
}

.mail-modal__icon-button {
  width: 48px;
  height: 48px;
  border: 1px solid transparent;
  background:
    linear-gradient(rgba(7, 23, 48, 0.92), rgba(12, 13, 42, 0.92)) padding-box,
    linear-gradient(135deg, rgba(0, 245, 255, 0.8), rgba(125, 61, 255, 0.76), rgba(255, 43, 214, 0.76)) border-box;
  box-shadow: 0 0 14px rgba(0, 245, 255, 0.1);
}

.mail-modal__icon-button svg {
  width: 23px;
  height: 23px;
  fill: none;
  stroke: #dffcff;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

.mail-modal__back { display: none; }
.mail-modal__close { right: 28px; width: 40px; height: 40px; transition: filter 160ms ease; }
.mail-modal__close svg { width: 25px; height: 25px; }
.mail-modal__close::after { content: ''; position: absolute; inset: -6px; border-radius: 50%; }

.mail-modal__body {
  display: grid;
  min-height: 0;
  overflow: hidden;
  flex: 1;
  grid-template-columns: minmax(360px, 458px) minmax(0, 1fr);
  gap: 24px;
  padding: 18px 24px 26px;
}

.mail-list-panel,
.mail-detail {
  min-height: 0;
  overflow: hidden;
  border: 1px solid rgba(72, 93, 166, 0.46);
  border-radius: 18px;
  background: linear-gradient(126deg, rgba(3, 19, 42, 0.76), rgba(12, 11, 39, 0.72) 55%, rgba(26, 9, 49, 0.7));
  box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.04);
}

.mail-list-panel {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  gap: 18px;
  overflow: visible;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

.mail-list-frame {
  position: relative;
  min-height: 0;
  overflow: hidden;
  box-sizing: border-box;
  border: 1px solid transparent;
  border-radius: 18px;
  background: rgba(8, 21, 42, 0.52);
  -webkit-backdrop-filter: blur(18px);
  backdrop-filter: blur(18px);
  box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.04);
}

.mail-list-frame::before {
  content: '';
  position: absolute;
  z-index: 1;
  inset: 0;
  padding: 1px;
  border-radius: inherit;
  background: linear-gradient(90deg, rgba(34, 223, 240, 0.46) 0%, rgba(122, 73, 237, 0.32) 100%);
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  pointer-events: none;
}

.mail-list {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  gap: 10px;
  padding: 16px;
  scrollbar-color: rgba(74, 212, 244, 0.64) rgba(8, 21, 42, 0.42);
  scrollbar-width: thin;
}

.mail-list::-webkit-scrollbar {
  display: block;
  width: 6px;
}

.mail-list::-webkit-scrollbar-track {
  margin-block: 4px;
  border-radius: 999px;
  background: rgba(8, 21, 42, 0.42);
}

.mail-list::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(34, 223, 240, 0.72), rgba(122, 73, 237, 0.62));
}

.mail-row {
  min-height: 98px;
  grid-template-columns: 52px minmax(0, 1fr) auto;
  gap: 12px;
  border: 1px solid rgba(41, 66, 94, 0.46);
  border-radius: 16px;
  padding: 16px 17px;
  background: rgba(7, 20, 38, 0.46);
  box-shadow: none;
  transition: border-color 180ms ease-out, background 180ms ease-out, box-shadow 180ms ease-out, transform 180ms ease-out;
}

.mail-row:hover {
  border-color: rgba(43, 234, 245, 0.34);
  background: rgba(16, 44, 76, 0.56);
  box-shadow: 0 0 10px rgba(24, 223, 242, 0.08);
  transform: none;
}

.mail-row--active,
.mail-row--active:hover {
  border: 1.5px solid transparent;
  background: linear-gradient(90deg, rgba(13, 220, 233, 0.16) 0%, rgba(120, 56, 244, 0.16) 100%);
  box-shadow: 0 0 16px 0 rgba(24, 223, 242, 0.16);
  transform: none;
}

.mail-row--active::before {
  content: '';
  position: absolute;
  z-index: 1;
  inset: -1.5px;
  padding: 1.5px;
  border-radius: inherit;
  background: linear-gradient(90deg, rgba(43, 234, 245, 0.86) 0%, rgba(183, 68, 241, 0.58) 100%);
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  pointer-events: none;
}

.mail-row--muted {
  color: rgba(137, 151, 185, 0.5);
  background: rgba(4, 12, 31, 0.42);
}

.mail-row--muted .mail-row__icon,
.mail-row--muted .mail-row__content,
.mail-row--muted .mail-row__expiry { opacity: 0.54; }

.mail-row--muted .mail-row__icon {
  filter: none;
}

/* The claimed asset already uses 50% fill opacity, so avoid dimming it twice. */
.mail-row--muted .mail-row__icon--claimed {
  opacity: 1;
}

.mail-row__icon {
  width: 44px;
  height: 47px;
  object-fit: contain;
}

.mail-row__content {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 12px;
}

.mail-row__content strong {
  overflow: hidden;
  color: #e5ecff;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.15;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mail-row__content time {
  color: #7283aa;
  font-size: 14px;
  font-weight: 500;
}

.mail-row__expiry {
  align-self: end;
  margin-bottom: 4px;
  color: #22ddec;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}

.mail-row__expiry.mail-row__expiry--done {
  color: rgba(122, 143, 189, 0.72);
  opacity: 1;
}

.mail-row__dot {
  top: 13px;
  right: 16px;
  width: 10px;
  height: 10px;
  background: #ff142a;
  box-shadow: 0 0 8px rgba(255, 20, 42, 0.8);
}

.mail-list-actions,
.mail-detail__actions {
  position: relative;
  display: grid;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  flex: none;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  padding: 0;
  border-top: 0;
  background: transparent;
}

.mail-list-actions::before {
  content: '';
  position: absolute;
  right: 0;
  bottom: calc(100% + 8px);
  left: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(34, 231, 245, 0.28) 0%, rgba(241, 61, 223, 0.18) 100%);
  pointer-events: none;
}

.mail-action {
  min-height: 52px;
  border-radius: 14px;
  color: #fff;
  font-size: 14px;
  font-weight: 750;
}

.mail-list-actions .mail-action {
  min-height: 44px;
  border-radius: 16px;
}

.mail-list-actions .mail-action--claim {
  border: 0;
}

.mail-list-actions .mail-action--delete {
  position: relative;
  border: 1px solid transparent;
  background: rgba(10, 23, 43, 0.64);
  box-shadow: none;
}

.mail-list-actions .mail-action--delete::before {
  content: '';
  position: absolute;
  inset: -1px;
  padding: 1px;
  border-radius: inherit;
  background: linear-gradient(90deg, rgba(72, 118, 156, 0.48) 0%, rgba(230, 60, 203, 0.46) 100%);
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  pointer-events: none;
}

.mail-action svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
}

.mail-action img {
  width: 20px;
  height: 20px;
  flex: 0 0 20px;
  object-fit: contain;
}

.mail-action--claim,
.mail-detail__claim,
.mail-claim-summary__confirm {
  border: 1px solid rgba(178, 239, 255, 0.56);
  background: linear-gradient(103.24deg, #00dfff 0%, #7d3dff 49%, #ff20c6 100%);
  box-shadow: 0 0 16px rgba(0, 245, 255, 0.16), 0 6px 18px rgba(125, 61, 255, 0.28);
}

.mail-action--delete {
  gap: 9px;
  border: 1px solid transparent;
  background:
    linear-gradient(rgba(4, 16, 39, 0.94), rgba(8, 13, 39, 0.94)) padding-box,
    linear-gradient(103.24deg, rgba(0, 245, 255, 0.7), rgba(125, 61, 255, 0.5), rgba(255, 43, 214, 0.72)) border-box;
  color: #dbe6ff;
}

.mail-action:disabled,
.mail-detail__claim:disabled {
  opacity: 1;
  color: rgba(220, 228, 247, 0.6);
  cursor: not-allowed;
}

.mail-action--claim:disabled,
.mail-detail__claim:disabled {
  border-color: rgba(120, 130, 170, 0.28);
  background: linear-gradient(96deg, rgba(65, 74, 106, 0.5), rgba(101, 76, 121, 0.5), rgba(71, 64, 98, 0.5));
  box-shadow: none;
}

.mail-detail {
  position: relative;
  display: flex;
  flex-direction: column;
  border-color: transparent;
  padding: 18px 30px 24px;
  background:
    linear-gradient(0deg, rgba(8, 20, 42, 0.5), rgba(8, 20, 42, 0.5)),
    linear-gradient(90deg, rgba(11, 49, 66, 0.12) 0%, rgba(42, 16, 53, 0.11) 100%);
  -webkit-backdrop-filter: blur(18px);
  backdrop-filter: blur(18px);
  box-shadow: 0 6px 22px 0 rgba(13, 205, 235, 0.1);
}

.mail-detail::before {
  content: '';
  position: absolute;
  z-index: 1;
  inset: 0;
  padding: 1px;
  border-radius: inherit;
  background: linear-gradient(90deg, rgba(43, 228, 242, 0.46) 0%, rgba(216, 64, 229, 0.34) 100%);
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  pointer-events: none;
}

.mail-detail--empty {
  align-items: center;
  justify-content: center;
  color: rgba(148, 163, 204, 0.68);
}

.mail-detail__heading {
  border-bottom: 1px solid rgba(99, 125, 181, 0.3);
  padding: 0 0 16px;
  background: transparent;
}

.mail-detail__heading-main {
  width: 100%;
  min-width: 0;
}

.mail-detail__meta {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}

.mail-detail .mail-detail__category {
  color: rgba(93, 236, 244, 1);
  -webkit-text-fill-color: rgba(93, 236, 244, 1);
  font-size: 12px;
  font-weight: 600;
  opacity: 1;
}

.mail-detail__heading h3 {
  margin-top: 8px;
  color: rgba(245, 250, 255, 1);
  font-size: 26px;
  font-weight: 700;
  line-height: 1.1;
}

.mail-detail__meta time {
  color: #7a8bb3;
  font-size: 12px;
  white-space: nowrap;
}

.mail-detail__scroll {
  padding: 18px 0;
}

.mail-detail__content {
  color: rgba(213, 226, 240, 1);
  font-size: 16px;
  font-weight: 400;
  line-height: 1.3;
}

.mail-detail__rewards {
  flex: none;
  padding-top: 12px;
}

.mail-detail__rewards h4 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 22px;
  color: rgba(35, 211, 226, 1);
  font-size: 18px;
  font-weight: 500;
}

.mail-detail__rewards h4 img {
  width: 20px;
  height: 20px;
  flex: 0 0 20px;
  object-fit: contain;
}

.mail-rewards,
.mail-claim-summary__rewards {
  display: flex;
  justify-content: flex-start;
  gap: 20px;
}

.mail-reward,
.mail-claim-summary__reward {
  position: relative;
  width: 124px;
  height: 124px;
  min-height: 124px;
  gap: 12px;
  overflow: hidden;
  border: 1px solid transparent;
  border-radius: 16px;
  background:
    linear-gradient(0deg, rgba(7, 20, 38, 0.46), rgba(7, 20, 38, 0.46)),
    linear-gradient(90deg, rgba(99, 227, 255, 0.08) 0%, rgba(105, 80, 244, 0.12) 100%);
  box-shadow: 0 5px 16px 0 rgba(99, 227, 255, 0.14);
}

.mail-reward::before,
.mail-claim-summary__reward::before {
  content: '';
  position: absolute;
  z-index: 1;
  inset: 0;
  padding: 1px;
  border-radius: inherit;
  background: linear-gradient(90deg, rgba(99, 227, 255, 0.56) 0%, rgba(105, 80, 244, 0.48) 100%);
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  pointer-events: none;
}

.mail-reward img,
.mail-reward__fallback {
  width: 64px;
  height: 64px;
}

.mail-reward strong {
  display: block;
  max-width: calc(100% - 12px);
  overflow: hidden;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.1;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mail-reward strong.mail-reward__amount--long {
  font-size: 15px;
}

.mail-reward strong.mail-reward__amount--very-long {
  font-size: 12px;
}

.mail-reward--claimed {
  background:
    linear-gradient(0deg, rgba(8, 22, 31, 0.62), rgba(8, 22, 31, 0.62)),
    linear-gradient(90deg, rgba(63, 255, 173, 0.08) 0%, rgba(51, 149, 229, 0.08) 100%);
  box-shadow: 0 5px 16px rgba(42, 219, 150, 0.1);
}

.mail-reward--claimed::before {
  background: linear-gradient(105deg, rgba(93, 255, 187, 0.64), rgba(60, 201, 229, 0.42));
}

.mail-reward--claimed > .mail-reward__icon,
.mail-reward--claimed > .mail-reward__fallback,
.mail-reward--claimed > strong {
  opacity: 0.38;
  filter: grayscale(0.35) saturate(0.72);
}

.mail-reward__claimed-overlay {
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: linear-gradient(180deg, rgba(5, 17, 27, 0.34), rgba(5, 17, 27, 0.66));
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}

.mail-reward .mail-reward__claimed-check {
  width: 38px;
  height: 38px;
  opacity: 1;
  filter: drop-shadow(0 0 7px rgba(61, 255, 157, 0.34));
}

.mail-reward__claimed-overlay > span {
  color: rgba(137, 255, 190, 0.94);
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
}

.mail-detail__actions {
  position: relative;
  grid-template-columns: 196px;
  justify-content: center;
  margin-top: auto;
  border: 0;
  padding: 34px 0 0;
  background: transparent;
}

.mail-detail__actions::before {
  content: '';
  position: absolute;
  top: 16px;
  right: 0;
  left: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(34, 231, 245, 0.28) 0%, rgba(241, 61, 223, 0.18) 100%);
  pointer-events: none;
}

.mail-detail__actions .mail-action {
  min-height: 48px;
  border: 0;
  border-radius: 15px;
  font-size: 15px;
  font-weight: 800;
}

.mail-detail__delete { display: none; }

.mail-claim-summary {
  position: fixed;
  z-index: 180;
  inset: 0;
  padding: 20px;
  background: rgba(1, 5, 18, 0.72);
  -webkit-backdrop-filter: blur(7px);
  backdrop-filter: blur(7px);
}

.mail-claim-summary__panel {
  width: min(760px, calc(100vw - 32px));
  overflow: hidden;
  border: 1px solid transparent;
  border-radius: 24px;
  background:
    linear-gradient(110deg, rgba(5, 26, 51, 0.98), rgba(13, 14, 45, 0.98) 56%, rgba(37, 10, 52, 0.98)) padding-box,
    linear-gradient(103.24deg, #00f5ff, #7d3dff 50%, #ff2bd6) border-box;
  box-shadow: 0 20px 70px rgba(0, 0, 0, 0.5), 0 0 26px rgba(125, 61, 255, 0.2);
}

.mail-claim-summary__panel > header {
  position: relative;
  display: flex;
  height: 88px;
  align-items: center;
  justify-content: center;
  border-bottom: 1px solid rgba(0, 245, 255, 0.2);
}

.mail-claim-summary__panel h3 {
  margin: 0;
  color: #f1f5ff;
  font-size: 30px;
  font-weight: 800;
}

.mail-claim-summary__panel header button {
  position: absolute;
  right: 24px;
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
  border: 1px solid rgba(0, 245, 255, 0.6);
  border-radius: 50%;
  background: rgba(6, 22, 49, 0.9);
  color: #defcff;
}

.mail-claim-summary__panel header svg {
  width: 21px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 2;
}

.mail-claim-summary__content {
  min-height: 430px;
  justify-content: center;
  gap: 54px;
  padding: 56px 30px;
}

.mail-claim-summary__confirm {
  width: min(280px, 76%);
  min-height: 58px;
  border-radius: 16px;
}

@media (max-width: 980px) and (min-width: 1001px) {
  .mail-modal__body { grid-template-columns: minmax(310px, 38%) minmax(0, 1fr); gap: 14px; padding: 14px; }
  .mail-row { min-height: 84px; padding: 12px; }
  .mail-detail { padding: 22px; }
  .mail-reward { width: 104px; height: 108px; min-height: 108px; }
}

@media (max-width: 1000px) {
  .mail-copy-desktop { display: none; }
  .mail-copy-mobile { display: inline; }
  .mail-modal__backdrop { align-items: center; padding: max(12px, env(safe-area-inset-top)) 14px max(12px, env(safe-area-inset-bottom)); }
  .mail-modal {
    width: 100%;
    height: min(854px, calc(100dvh - 24px));
    min-height: 0;
    border-radius: 24px;
  }
  .mail-modal__header {
    width: 100%;
    height: 76px;
    justify-content: center;
    margin: 0;
    padding: 0 52px;
  }
  .mail-modal__header h2 { font-size: 26px; }
  .mail-modal__icon-button { width: 32px; height: 32px; }
  .mail-modal__icon-button svg { width: 23px; height: 23px; }
  .mail-modal__close { right: 14px; width: 32px; height: 32px; }
  .mail-modal__close svg { width: 24px; height: 24px; }
  .mail-modal__back { display: grid; left: 14px; }
  .mail-modal__body { display: block; padding: 20px; }
  .mail-modal__body--detail { padding: 0; }
  .mail-list-panel,
  .mail-detail { height: 100%; }
  .mail-list-panel {
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
  }
  .mail-list-frame { border: 0; }
  .mail-list-frame {
    width: calc(100% + 18px);
    margin-right: -18px;
    overflow: visible;
    border-radius: 0;
  }
  .mail-list-frame::before { display: none; }
  .mail-detail {
    border: 0;
    border-radius: 18px;
    background: linear-gradient(90deg, rgba(11, 49, 66, 0.2) 0%, rgba(42, 16, 53, 0.18) 100%);
    -webkit-backdrop-filter: blur(18px);
    backdrop-filter: blur(18px);
    box-shadow: 0 6px 22px 0 rgba(13, 205, 235, 0.1);
  }
  .mail-detail::before { display: none; }
  .mail-modal__body--detail .mail-list-panel { display: none; }
  .mail-modal__body:not(.mail-modal__body--detail) .mail-detail { display: none; }
  .mail-list {
    width: 100%;
    gap: 12px;
    padding: 0 18px 0 0;
  }
  .mail-row {
    min-height: 94px;
    grid-template-columns: 48px minmax(0, 1fr) auto;
    gap: 12px;
    border-radius: 16px;
    padding: 15px 15px;
  }
  .mail-row__icon { width: 42px; height: 45px; }
  .mail-row__content { gap: 10px; }
  .mail-row__content strong { padding-right: 16px; font-size: 15px; }
  .mail-row__content time { font-size: 12px; }
  .mail-row__expiry { font-size: 10px; }
  .mail-list-actions { gap: 12px; padding: 0; background: transparent; }
  .mail-action { min-height: 58px; border-radius: 15px; font-size: 16px; }
  .mail-list-actions .mail-action { min-height: 46px; border-radius: 17px; }
  .mail-detail {
    box-sizing: border-box;
    padding: 18px;
  }
  .mail-detail__heading { display: none; }
  .mail-detail__scroll {
    width: calc(100% + 18px);
    box-sizing: border-box;
    margin-right: -18px;
    padding: 0 20px 18px 2px;
  }
  .mail-detail__scroll::-webkit-scrollbar-track { margin-block: 4px; }
  .mail-detail__content { font-size: 16px; line-height: 1.65; }
  .mail-detail__rewards { margin-top: auto; padding-top: 20px; }
  .mail-detail__rewards h4 { margin-bottom: 20px; }
  .mail-rewards { gap: 10px; }
  .mail-reward {
    width: 74px;
    height: 74px;
    min-height: 74px;
    gap: 5px;
    border-radius: 12px;
  }
  .mail-reward img,
  .mail-reward__fallback { width: 36px; height: 36px; }
  .mail-reward strong { font-size: 13px; }
  .mail-reward strong.mail-reward__amount--long { font-size: 11px; }
  .mail-reward strong.mail-reward__amount--very-long { font-size: 9px; }
  .mail-reward__claimed-overlay { gap: 3px; }
  .mail-reward .mail-reward__claimed-check { width: 28px; height: 28px; }
  .mail-reward__claimed-overlay > span { font-size: 8px; }
  .mail-detail__actions { grid-template-columns: 144px; justify-content: center; gap: 0; padding-top: 32px; }
  .mail-detail__actions::before { top: 14px; }
  .mail-detail__actions .mail-action { min-height: 46px; border: 0; font-size: 15px; }
  .mail-detail__delete { display: none; }
  .mail-claim-summary__panel { border-radius: 22px; }
  .mail-claim-summary__panel > header { height: 76px; }
  .mail-claim-summary__panel h3 { font-size: 25px; }
  .mail-claim-summary__panel header button { right: 14px; width: 40px; height: 40px; }
  .mail-claim-summary__content { min-height: 380px; gap: 48px; padding: 48px 20px; }
  .mail-claim-summary__rewards { width: 100%; gap: 10px; }
  .mail-claim-summary__rewards .mail-reward { width: 74px; height: 74px; min-height: 74px; }
  .mail-claim-summary__confirm { min-height: 56px; }
}
</style>
