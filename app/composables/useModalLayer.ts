import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue'

type ModalLayerOptions = {
  /** 弹层是否处于打开状态。 */
  isOpen: () => boolean
  /** 弹层容器（带 role="dialog" 的那个元素）。 */
  panel: Ref<HTMLElement | null>
  /** 关闭回调：由 Esc / 浏览器返回键触发，通常传入弹层自身的 close 方法。 */
  onClose: () => void
  /** 是否用 Esc 关闭。弹层内部已自行监听 Esc 时传 false，避免重复关闭。 */
  closeOnEscape?: boolean
  /** 是否接管浏览器后退 / 安卓返回键。自动弹出的营销弹窗建议传 false。 */
  closeOnBack?: boolean
  /** 关闭后是否把焦点还给触发元素。 */
  restoreFocus?: boolean
  /** 打开后是否把焦点移入弹层。 */
  focusOnOpen?: boolean
}

const HISTORY_LAYER_KEY = '__appModalLayerId'
/** 弹层关闭后延迟回收历史记录，等这一次点击可能引发的路由跳转先落地。 */
const HISTORY_CLEANUP_DELAY = 240

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not(:disabled)',
  'input:not(:disabled)',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  'iframe',
  'audio[controls]',
  'video[controls]',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

/** 只有栈顶弹层响应 Esc 与 Tab 循环，避免多层级联关闭。 */
const layerStack: number[] = []
let layerSeed = 0

function isTopLayer(layerId: number) {
  return layerStack[layerStack.length - 1] === layerId
}

function focusableWithin(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)]
    .filter(element => element.getClientRects().length > 0 && element.getAttribute('aria-hidden') !== 'true')
}

/**
 * 统一弹层行为：Esc 关闭、焦点陷阱、焦点归还，以及把浏览器后退 / 安卓返回键
 * 变成"关闭当前弹层"而不是"离开页面"。
 */
export function useModalLayer(options: ModalLayerOptions) {
  const layerId = ++layerSeed
  const closeOnEscape = options.closeOnEscape ?? true
  const closeOnBack = options.closeOnBack ?? true
  const restoreFocus = options.restoreFocus ?? true
  const focusOnOpen = options.focusOnOpen ?? true

  let isActive = false
  let pushedHistoryEntry = false
  let navigatedWhileActive = false
  let openedPath = ''
  let restoreFocusTarget: HTMLElement | null = null
  let layerRoot: HTMLElement | null = null
  let removeAfterEach: (() => void) | null = null
  let historyCleanupTimer: number | null = null

  const router = useRouter()

  function handleKeydown(event: KeyboardEvent) {
    if (!isActive || !isTopLayer(layerId)) return

    if (event.key === 'Escape') {
      if (!closeOnEscape || event.defaultPrevented) return
      event.preventDefault()
      options.onClose()
      return
    }

    if (event.key !== 'Tab') return

    const root = options.panel.value
    if (!root) return

    const items = focusableWithin(root)
    if (!items.length) {
      event.preventDefault()
      root.focus({ preventScroll: true })
      return
    }

    const first = items[0]!
    const last = items[items.length - 1]!
    const active = document.activeElement as HTMLElement | null

    if (!active || !root.contains(active)) {
      event.preventDefault()
      ;(event.shiftKey ? last : first).focus({ preventScroll: true })
      return
    }

    if (event.shiftKey && active === first) {
      event.preventDefault()
      last.focus({ preventScroll: true })
      return
    }

    if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus({ preventScroll: true })
    }
  }

  function handlePopState() {
    if (!isActive || !closeOnBack || !pushedHistoryEntry) return
    if (window.history.state?.[HISTORY_LAYER_KEY] === layerId) return

    pushedHistoryEntry = false
    options.onClose()
  }

  function activate() {
    if (isActive) return
    isActive = true
    layerStack.push(layerId)
    navigatedWhileActive = false
    openedPath = router.currentRoute.value.path

    const active = document.activeElement
    restoreFocusTarget = active instanceof HTMLElement && active !== document.body ? active : null

    if (closeOnBack) {
      const state = { ...(window.history.state as Record<string, unknown> | null ?? {}) }
      state[HISTORY_LAYER_KEY] = layerId
      window.history.pushState(state, '')
      pushedHistoryEntry = true
      // 弹层打开期间如果发生了路由跳转（例如弹层里的链接、登录成功后的跳转），
      // 说明这条历史记录已经被后续导航接管，关闭时不能再回退。
      removeAfterEach = router.afterEach((to) => {
        // 只有真正换了页面才算"这次跳转接管了历史记录"；
        // 打开弹层时的 query 变化（如 ?auth=login）不算。
        if (to.path !== openedPath) navigatedWhileActive = true
      })
    }

    document.addEventListener('keydown', handleKeydown)
    window.addEventListener('popstate', handlePopState)

    void nextTick(() => {
      if (!isActive) return

      const root = options.panel.value
      if (!root) return
      layerRoot = root

      if (!focusOnOpen || root.contains(document.activeElement)) return

      // 聚焦容器本身而不是第一个输入框：移动端不会因此弹出键盘，
      // 键盘用户按 Tab 仍会进入容器内的第一个可聚焦元素。
      if (!root.hasAttribute('tabindex')) {
        root.setAttribute('tabindex', '-1')
        root.dataset.modalLayerTabindex = 'true'
      }
      root.focus({ preventScroll: true })
    })
  }

  function deactivate() {
    if (!isActive) return
    isActive = false

    removeAfterEach?.()
    removeAfterEach = null
    if (historyCleanupTimer !== null) {
      window.clearTimeout(historyCleanupTimer)
      historyCleanupTimer = null
    }

    const stackIndex = layerStack.indexOf(layerId)
    if (stackIndex >= 0) layerStack.splice(stackIndex, 1)

    document.removeEventListener('keydown', handleKeydown)
    window.removeEventListener('popstate', handlePopState)

    if (layerRoot?.dataset.modalLayerTabindex === 'true') {
      layerRoot.removeAttribute('tabindex')
      delete layerRoot.dataset.modalLayerTabindex
    }
    layerRoot = null

    // 主动关闭（点关闭按钮 / 点遮罩）时把压入的历史记录弹掉，
    // 否则用户下一次按返回键会停在"弹层已关闭"的这一笔历史里。
    // 延迟到路由跳转落地后再判断，避免把用户刚点的跳转一起回退掉。
    if (closeOnBack && pushedHistoryEntry) {
      pushedHistoryEntry = false
      const shouldPopHistory = !navigatedWhileActive
      historyCleanupTimer = window.setTimeout(() => {
        historyCleanupTimer = null
        if (!shouldPopHistory || navigatedWhileActive) return
        if (window.history.state?.[HISTORY_LAYER_KEY] !== layerId) return
        window.history.back()
      }, HISTORY_CLEANUP_DELAY)
    }

    if (!restoreFocus) {
      restoreFocusTarget = null
      return
    }

    const target = restoreFocusTarget
    restoreFocusTarget = null
    if (!target?.isConnected) return

    void nextTick(() => {
      if (target.isConnected) target.focus({ preventScroll: true })
    })
  }

  watch(options.isOpen, (open) => {
    // 服务端渲染阶段没有 document / history，一律跳过。
    if (!import.meta.client) return
    if (open) activate()
    else deactivate()
  }, { immediate: true, flush: 'post' })

  onBeforeUnmount(() => {
    if (!import.meta.client) return
    deactivate()
    restoreFocusTarget = null
  })
}
