<script setup lang="ts">
import { CARNIVAL_V3_BUTTON_SPINE_ASSET, CARNIVAL_V3_CHEST_SPINE_ASSET, CARNIVAL_V3_SWITCH_SPINE_ASSET, DAILY_CHECKIN_SPINE_ASSET, NEW_PLAYER_GIFT_SPINE_ASSET, TREASURE_VAULT_SPINE_ASSET, disposeSpineElement, disposeSpineOverlay, ensureBodySpineOverlay } from '~/utils/spineWebcomponents'

const brand = useBrand()
const SPINE_WEBCOMPONENTS_SCRIPT_URL = '/vendor/spine/spine-webcomponents-4.2.119.min.js'

interface SpinePreviewLayer {
  id: string
  title: string
  atlasUrl: string
  skeletonUrl: string
  imageUrl: string
  animation?: string
  loop?: boolean
  animationBounds?: string
  skin?: string
  overlayId?: string
  fit?: 'contain' | 'cover' | 'fill' | 'height' | 'none' | 'origin' | 'scaleDown' | 'width'
  xAxis?: number
  yAxis?: number
  padLeft?: number
  padRight?: number
  padTop?: number
  padBottom?: number
}

interface SpinePreviewAsset {
  id: string
  title: string
  folderLabel: string
  overlayId: string
  loadedLabel: string
  atlasUrl?: string
  skeletonUrl?: string
  imageUrl?: string
  layers?: readonly SpinePreviewLayer[]
  loop?: boolean
  syncLayerBounds?: boolean
}

const spinePreviewAssets = [
  {
    id: 'vault',
    title: 'SC Treasure Vault',
    folderLabel: '/public/spine/vault',
    overlayId: 'vault-preview',
    loadedLabel: 'Vault animation loaded.',
    ...TREASURE_VAULT_SPINE_ASSET,
  },
  {
    id: 'daily-checkin-p3',
    title: 'Daily Check-In · Car P3',
    folderLabel: '/public/spine/daily-checkin',
    overlayId: 'daily-checkin-p3-preview',
    loadedLabel: 'Daily Check-In car animation loaded.',
    layers: [{ id: 'daily-checkin-p3', title: 'Car', ...DAILY_CHECKIN_SPINE_ASSET }],
  },
  {
    id: 'savings-p3-jambox',
    title: 'Savings P3 · Jambox',
    folderLabel: '/public/spine/savings-p3/Jambox',
    overlayId: 'savings-p3-jambox-preview',
    loadedLabel: 'Savings P3 Jambox loaded.',
    atlasUrl: '/spine/savings-p3/Jambox/CunQianGuan_P3_Zhu_Sp.atlas',
    skeletonUrl: '/spine/savings-p3/Jambox/CunQianGuan_P3_Zhu_Sp.skel',
    imageUrl: '/spine/savings-p3/Jambox/CunQianGuan_P3_Zhu_Sp.webp',
  },
  {
    id: 'savings-p3-battery',
    title: 'Savings P3 · Battery',
    folderLabel: '/public/spine/savings-p3/DianChi',
    overlayId: 'savings-p3-battery-preview',
    loadedLabel: 'Savings P3 battery loaded.',
    atlasUrl: '/spine/savings-p3/DianChi/CunQianGuan_P3_DianChi.atlas',
    skeletonUrl: '/spine/savings-p3/DianChi/CunQianGuan_P3_DianChi.skel',
    imageUrl: '/spine/savings-p3/DianChi/CunQianGuan_P3_DianChi.webp',
  },
  {
    id: 'mei-ri-cai-fu-dc',
    title: 'Fortune Day By Day',
    folderLabel: '/public/spine/MeiRiCaiFu_DC',
    overlayId: 'mei-ri-cai-fu-dc-preview',
    loadedLabel: 'Loaded MeiRiCaiFu DC with spine-webcomponents@4.2.119.',
    layers: [{
      id: 'mei-ri-cai-fu-dc',
      title: 'Fortune Day By Day',
      atlasUrl: '/spine/MeiRiCaiFu_DC/Fortune_Day_By_Day.atlas',
      skeletonUrl: '/spine/MeiRiCaiFu_DC/Fortune_Day_By_Day.skel',
      imageUrl: '/spine/MeiRiCaiFu_DC/Fortune_Day_By_Day.webp',
      animation: 'Idle',
      animationBounds: 'Idle',
    }],
  },
  {
    id: 'zhuanpan-dc-normal',
    title: 'ZhuanPan DC - Normal',
    folderLabel: '/public/spine/zhuanpan_dc/PuTong',
    overlayId: 'zhuanpan-dc-normal-preview',
    loadedLabel: 'Loaded ZhuanPan DC Normal with spine-webcomponents@4.2.119.',
    layers: [
      {
        id: 'zhuanpan-dc-normal-button',
        title: 'Normal Button',
        atlasUrl: '/spine/zhuanpan_dc/PuTong/AnNiu/ZhuanPan_HZQ_PT_Sp.atlas',
        skeletonUrl: '/spine/zhuanpan_dc/PuTong/AnNiu/ZhuanPan_HZQ_PT_Sp.skel',
        imageUrl: '/spine/zhuanpan_dc/PuTong/AnNiu/ZhuanPan_HZQ_PT_Sp.webp',
        animation: 'Zhuan',
        animationBounds: 'Zhuan',
        overlayId: 'zhuanpan-dc-normal-button-preview',
      },
      {
        id: 'zhuanpan-dc-normal-light',
        title: 'Normal Light',
        atlasUrl: '/spine/zhuanpan_dc/PuTong/Deng/ZhuanPan_HZQ_PT_Sp.atlas',
        skeletonUrl: '/spine/zhuanpan_dc/PuTong/Deng/ZhuanPan_HZQ_PT_Sp.skel',
        imageUrl: '/spine/zhuanpan_dc/PuTong/Deng/ZhuanPan_HZQ_PT_Sp.webp',
        animation: 'Idle',
        animationBounds: 'Idle,Zhuan',
        overlayId: 'zhuanpan-dc-normal-light-preview',
      },
    ],
  },
  {
    id: 'zhuanpan-dc-vip',
    title: 'ZhuanPan DC - VIP',
    folderLabel: '/public/spine/zhuanpan_dc/Vip',
    overlayId: 'zhuanpan-dc-vip-preview',
    loadedLabel: 'Loaded ZhuanPan DC VIP with spine-webcomponents@4.2.119.',
    layers: [
      {
        id: 'zhuanpan-dc-vip-button',
        title: 'VIP Button',
        atlasUrl: '/spine/zhuanpan_dc/Vip/AnNiu/ZhuanPan_HZQ_VIP_Sp.atlas',
        skeletonUrl: '/spine/zhuanpan_dc/Vip/AnNiu/ZhuanPan_HZQ_VIP_Sp.skel',
        imageUrl: '/spine/zhuanpan_dc/Vip/AnNiu/ZhuanPan_HZQ_VIP_Sp.webp',
        animation: 'Zhuan',
        animationBounds: 'Zhuan',
        overlayId: 'zhuanpan-dc-vip-button-preview',
      },
      {
        id: 'zhuanpan-dc-vip-light',
        title: 'VIP Light',
        atlasUrl: '/spine/zhuanpan_dc/Vip/Deng/ZhuanPan_HZQ_VIP_Sp.atlas',
        skeletonUrl: '/spine/zhuanpan_dc/Vip/Deng/ZhuanPan_HZQ_VIP_Sp.skel',
        imageUrl: '/spine/zhuanpan_dc/Vip/Deng/ZhuanPan_HZQ_VIP_Sp.webp',
        animation: 'Idle',
        animationBounds: 'Idle,Zhuan',
        overlayId: 'zhuanpan-dc-vip-light-preview',
      },
    ],
  },
  {
    id: 'carnival-spin-button',
    title: 'Carnival · Spin Button',
    folderLabel: '/public/spine/carnival_v3/AnNiu',
    overlayId: 'carnival-spin-button-preview',
    loadedLabel: 'Carnival spin button loaded.',
    layers: [{
      id: 'carnival-spin-button',
      title: 'Spin Button',
      ...CARNIVAL_V3_BUTTON_SPINE_ASSET,
      animationBounds: '1Idle,2AnXia',
    }],
  },
  {
    id: 'carnival-switch-button',
    title: 'Carnival · Switch Button',
    folderLabel: '/public/spine/carnival_v3/QieHuan',
    overlayId: 'carnival-switch-button-preview',
    loadedLabel: 'Carnival wheel switch loaded.',
    layers: [{
      id: 'carnival-switch-button',
      title: 'Switch Button',
      ...CARNIVAL_V3_SWITCH_SPINE_ASSET,
      animationBounds: '1Normal_Idle,2Normal-VIP,3VIP_Idle,4VIP_Normal',
    }],
  },
  {
    id: 'carnival-chest',
    title: 'Carnival · Chest',
    folderLabel: '/public/spine/carnival_v3/XiangZi',
    overlayId: 'carnival-chest-preview',
    loadedLabel: 'Carnival chest animation loaded.',
    layers: [{
      id: 'carnival-chest',
      title: 'Chest',
      ...CARNIVAL_V3_CHEST_SPINE_ASSET,
      skin: 'XZ_Normal',
    }],
  },
  {
    id: 'bonus-ladder-title-new',
    title: 'Bonus Ladder - New Title',
    folderLabel: '/public/spine/bonus-ladder/Logo',
    overlayId: 'bonus-ladder-title-new-preview',
    loadedLabel: 'Loaded the new Bonus Ladder title with spine-webcomponents@4.2.119.',
    layers: [{
      id: 'bonus-ladder-title-new',
      title: 'Bonus Ladder - New Title',
      atlasUrl: '/spine/bonus-ladder/Logo/Bonus Ladder.atlas',
      skeletonUrl: '/spine/bonus-ladder/Logo/Bonus Ladder.skel',
      imageUrl: '/spine/bonus-ladder/Logo/Bonus Ladder.webp',
      animation: 'animation',
      animationBounds: 'animation',
    }],
  },
  {
    id: 'bonus-ladder-paid-ui-new',
    title: 'Bonus Ladder - New Paid UI',
    folderLabel: '/public/spine/bonus-ladder/Kuang',
    overlayId: 'bonus-ladder-paid-ui-new-preview',
    loadedLabel: 'Loaded the new Bonus Ladder paid UI with spine-webcomponents@4.2.119.',
    layers: [{
      id: 'bonus-ladder-paid-ui-new',
      title: 'Bonus Ladder - New Paid UI',
      atlasUrl: '/spine/bonus-ladder/Kuang/BonusKuang.atlas',
      skeletonUrl: '/spine/bonus-ladder/Kuang/BonusKuang.skel',
      imageUrl: '/spine/bonus-ladder/Kuang/BonusKuang.webp',
      animation: 'animation',
      animationBounds: 'animation',
    }],
  },
  {
    id: 'bonus-ladder-claimable-ui',
    title: 'Bonus Ladder - Claimable Frame',
    folderLabel: '/public/spine/bonus-ladder/KuangPT',
    overlayId: 'bonus-ladder-claimable-ui-preview',
    loadedLabel: 'Loaded the Bonus Ladder claimable frame with spine-webcomponents@4.2.119.',
    layers: [{
      id: 'bonus-ladder-claimable-ui',
      title: 'Bonus Ladder - Claimable Frame',
      atlasUrl: '/spine/bonus-ladder/KuangPT/BonusPTKuang.atlas',
      skeletonUrl: '/spine/bonus-ladder/KuangPT/BonusPTKuang.skel',
      imageUrl: '/spine/bonus-ladder/KuangPT/BonusPTKuang.webp',
      animation: 'animation',
      animationBounds: 'animation',
    }],
  },
  {
    id: 'san-xuan-yi',
    title: 'New Player Gift - SanXuanYi DC',
    folderLabel: '/public/spine/SanXuanYi',
    atlasUrl: NEW_PLAYER_GIFT_SPINE_ASSET.atlasUrl,
    skeletonUrl: NEW_PLAYER_GIFT_SPINE_ASSET.skeletonUrl,
    imageUrl: NEW_PLAYER_GIFT_SPINE_ASSET.imageUrl,
    loop: false,
    overlayId: 'san-xuan-yi-preview',
    loadedLabel: 'Loaded the New Player Gift DC animation with spine-webcomponents@4.2.119.',
  },
  {
    id: 'baoxiang',
    title: 'BaoXiang Box',
    folderLabel: '/public/spine/BaoXiang',
    atlasUrl: '/spine/BaoXiang/BaoXiang.atlas',
    skeletonUrl: '/spine/BaoXiang/BaoXiang.skel',
    imageUrl: '/spine/BaoXiang/BaoXiang.webp',
    overlayId: 'baoxiang-preview',
    loadedLabel: 'Loaded BaoXiang with spine-webcomponents@4.2.119.',
  },
] as const satisfies readonly SpinePreviewAsset[]

const selectedAssetId = ref<(typeof spinePreviewAssets)[number]['id']>('vault')
const selectedAnimation = ref('')
const availableAnimationsByLayer = ref<{ id: string; title: string; animations: string[] }[]>([])
const availableAnimations = computed(() => availableAnimationsByLayer.value[0]?.animations ?? [])
const selectedAsset = computed<SpinePreviewAsset>(() => spinePreviewAssets.find(asset => asset.id === selectedAssetId.value) ?? spinePreviewAssets[0])
const selectedAnimationsByLayer = ref<Record<string, string>>({})
const commonAnimations = computed(() => {
  const [firstLayer, ...otherLayers] = availableAnimationsByLayer.value
  if (!firstLayer) return []
  return firstLayer.animations.filter(animation => otherLayers.every(layer => layer.animations.includes(animation)))
})
const stageContainer = ref<HTMLElement | null>(null)
const status = ref('Loading Spine 4.2 runtime...')
const errorMessage = ref('')
const debugInfo = ref('')
const isReady = ref(false)
const isTestingWalletRewardFly = ref(false)
const { playWalletRewardFlights } = useWalletRewardFly()

let spineElements: HTMLElement[] = []
let mountedAssetId = ''
let spineMountId = 0

useHead({
  title: `Spine 4.2 Preview - ${brand.fullName}`,
})

function loadExternalScript(url: string) {
  return new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(`script[src="${url}"]`)
    if (existingScript?.dataset.loaded === 'true') {
      resolve()
      return
    }

    const script = existingScript ?? document.createElement('script')
    script.src = url
    script.async = true
    script.onload = () => {
      script.dataset.loaded = 'true'
      resolve()
    }
    script.onerror = () => reject(new Error(`Failed to load ${url}`))

    if (!existingScript) document.head.appendChild(script)
  })
}

async function loadSpineWebcomponentsRuntime() {
  if (customElements.get('spine-skeleton')) {
    debugInfo.value = 'spine-webcomponents already registered.'
    return
  }

  await loadExternalScript(SPINE_WEBCOMPONENTS_SCRIPT_URL)
  debugInfo.value = `spine-webcomponents 4.2 registered: ${Boolean(customElements.get('spine-skeleton'))}`

  if (!customElements.get('spine-skeleton')) {
    throw new Error('spine-webcomponents failed to register <spine-skeleton>.')
  }
}

function getAssetLayers(asset: SpinePreviewAsset) {
  if (asset.layers?.length) return asset.layers.map(layer => ({ ...layer, loop: layer.loop ?? asset.loop }))
  if (!asset.atlasUrl || !asset.skeletonUrl || !asset.imageUrl) return []

  return [{
    id: asset.id,
    title: asset.title,
    atlasUrl: asset.atlasUrl,
    skeletonUrl: asset.skeletonUrl,
    imageUrl: asset.imageUrl,
    loop: asset.loop,
  }]
}

function shouldLoopAnimation(layerIndex = 0) {
  return getAssetLayers(selectedAsset.value)[layerIndex]?.loop !== false
}

function setAnimationOnReadyElement(animation: string) {
  const readyElement = spineElements[0] as unknown as {
    state?: {
      setAnimation: (trackIndex: number, animationName: string, loop: boolean) => unknown
      setEmptyAnimation: (trackIndex: number) => unknown
    }
  } | null

  if (!readyElement?.state) return false

  selectedAnimation.value = animation
  if (animation) {
    const loop = shouldLoopAnimation()
    readyElement.state.setAnimation(0, animation, loop)
    status.value = loop
      ? `Playing ${animation}`
      : `Playing ${animation} once · held on final frame`
  } else {
    readyElement.state.setEmptyAnimation(0)
    status.value = 'Default pose loaded'
  }
  return true
}

function setAnimationOnLayer(layerIndex: number, animation: string) {
  const layer = availableAnimationsByLayer.value[layerIndex]
  const readyElement = spineElements[layerIndex] as unknown as {
    state?: {
      setAnimation: (trackIndex: number, animationName: string, loop: boolean) => unknown
      setEmptyAnimation: (trackIndex: number) => unknown
    }
  } | null

  if (!layer || !readyElement?.state) return false

  selectedAnimationsByLayer.value = {
    ...selectedAnimationsByLayer.value,
    [layer.id]: animation,
  }

  if (layerIndex === 0) selectedAnimation.value = animation

  if (animation) {
    const loop = shouldLoopAnimation(layerIndex)
    readyElement.state.setAnimation(0, animation, loop)
    status.value = loop
      ? `Playing ${layer.title}: ${animation}`
      : `Playing ${layer.title}: ${animation} once · held on final frame`
  } else {
    readyElement.state.setEmptyAnimation(0)
    status.value = `${layer.title}: default pose loaded`
  }
  return true
}

function playLayerAnimation(layerId: string, animation: string) {
  const layerIndex = availableAnimationsByLayer.value.findIndex(layer => layer.id === layerId)
  if (layerIndex < 0 || setAnimationOnLayer(layerIndex, animation)) return
  void mountSpine()
}

function playAnimationOnAllLayers(animation: string) {
  let playedLayers = 0
  availableAnimationsByLayer.value.forEach((layer, index) => {
    if (!layer.animations.includes(animation)) return
    if (setAnimationOnLayer(index, animation)) playedLayers += 1
  })
  if (playedLayers > 0) status.value = `Playing ${animation} on ${playedLayers} layers`
}

async function mountSpine(animation = selectedAnimation.value) {
  const asset = selectedAsset.value
  if (isReady.value && mountedAssetId === asset.id && setAnimationOnReadyElement(animation)) return
  if (!stageContainer.value) return

  selectedAnimation.value = animation
  status.value = animation ? `Trying animation: ${animation}` : `Loading ${asset.title}...`
  errorMessage.value = ''
  isReady.value = false

  destroySpine()
  const mountId = spineMountId
  const layers = getAssetLayers(asset)
  const stage = stageContainer.value

  if (!layers.length || !stage) {
    errorMessage.value = `${asset.title} has no Spine layers configured.`
    status.value = `${asset.title} load failed`
    return
  }

  layers.forEach((layer) => {
    ensureBodySpineOverlay(layer.overlayId || asset.overlayId, {
      className: 'spine-preview-overlay',
      parent: stage,
    })
  })

  spineElements = layers.map((layer, index) => {
    const element = document.createElement('spine-skeleton')
    element.setAttribute('overlay-id', layer.overlayId || asset.overlayId)
    element.setAttribute('atlas', layer.atlasUrl)
    element.setAttribute('skeleton', layer.skeletonUrl)
    element.setAttribute('fit', layer.fit ?? 'contain')
    element.setAttribute('pad-left', String(layer.padLeft ?? 0.02))
    element.setAttribute('pad-right', String(layer.padRight ?? 0.02))
    element.setAttribute('pad-top', String(layer.padTop ?? 0.02))
    element.setAttribute('pad-bottom', String(layer.padBottom ?? 0.02))
    if (layer.xAxis !== undefined) element.setAttribute('x-axis', String(layer.xAxis))
    if (layer.yAxis !== undefined) element.setAttribute('y-axis', String(layer.yAxis))
    element.setAttribute('spinner', '')
    element.setAttribute('clip', 'false')
    element.setAttribute('start-when-visible', '')
    element.style.width = '100%'
    element.style.height = '100%'

    const initialAnimation = index === 0 && animation ? animation : layer.animation
    if (initialAnimation) element.setAttribute('animation', initialAnimation)
    if (layer.animationBounds) element.setAttribute('animation-bounds', layer.animationBounds)
    if (layer.skin) element.setAttribute('skin', layer.skin)

    stage.appendChild(element)
    return element
  })

  mountedAssetId = asset.id

  try {
    await Promise.all(spineElements.map(element => (element as { whenReady?: Promise<unknown> }).whenReady))
    if (mountId !== spineMountId || mountedAssetId !== asset.id) return

    if (asset.syncLayerBounds && spineElements.length > 1) {
      const sourceBounds = (spineElements[0] as unknown as { bounds?: { x: number; y: number; width: number; height: number } }).bounds
      if (sourceBounds && sourceBounds.width > 0 && sourceBounds.height > 0) {
        const syncedBounds = {
          x: sourceBounds.x,
          y: sourceBounds.y,
          width: sourceBounds.width,
          height: sourceBounds.height,
        }
        spineElements.slice(1).forEach((element) => {
          const target = element as unknown as { bounds: { x: number; y: number; width: number; height: number } }
          target.bounds = { ...syncedBounds }
        })
      }
    }

    availableAnimationsByLayer.value = spineElements.map((element, index) => {
      const skeletonData = (element as unknown as { skeleton?: { data?: { animations?: { name?: string }[] } } }).skeleton?.data
      return {
        id: layers[index]?.id ?? `${index}`,
        title: layers[index]?.title ?? `Layer ${index + 1}`,
        animations: Array.isArray(skeletonData?.animations)
          ? skeletonData.animations.map(item => item.name || '').filter(Boolean)
          : [],
      }
    })

    selectedAnimationsByLayer.value = Object.fromEntries(
      availableAnimationsByLayer.value.map((layer, index) => [
        layer.id,
        index === 0 && animation
          ? animation
          : layers[index]?.animation || layer.animations[0] || '',
      ]),
    )

    isReady.value = true
    const nextAnimation = animation || layers[0]?.animation || availableAnimations.value[0] || ''
    if (nextAnimation) {
      setAnimationOnReadyElement(nextAnimation)
    } else {
      status.value = 'Default pose loaded'
    }
    debugInfo.value = asset.loadedLabel
  } catch (error) {
    if (mountId !== spineMountId) return
    errorMessage.value = error instanceof Error ? error.message : `${asset.title} asset failed to load.`
    status.value = `${asset.title} load failed`
  }
}

function selectAsset(assetId: (typeof spinePreviewAssets)[number]['id']) {
  if (selectedAssetId.value === assetId) return
  selectedAssetId.value = assetId
  selectedAnimation.value = ''
  availableAnimationsByLayer.value = []
  selectedAnimationsByLayer.value = {}
  void mountSpine('')
}

function selectCard(cardIndex: number) {
  if (selectedAssetId.value !== 'san-xuan-yi') return
  status.value = `Card ${cardIndex} selected`
}

function playAnimation(animation: string) {
  if (setAnimationOnReadyElement(animation)) return
  void mountSpine(animation)
}

async function testWalletRewardFly(event: MouseEvent) {
  if (isTestingWalletRewardFly.value) return
  const origin = event.currentTarget as HTMLElement | null
  if (!origin) return

  isTestingWalletRewardFly.value = true
  try {
    await playWalletRewardFlights(['GC', 'SC'], {
      origin,
      showOriginBase: false,
    })
  } finally {
    isTestingWalletRewardFly.value = false
  }
}

function destroySpine() {
  spineMountId += 1
  const mountedAsset = spinePreviewAssets.find(asset => asset.id === mountedAssetId) ?? selectedAsset.value
  spineElements.forEach(disposeSpineElement)
  spineElements = []
  mountedAssetId = ''
  getAssetLayers(mountedAsset).forEach(layer => disposeSpineOverlay(layer.overlayId || mountedAsset.overlayId))
  stageContainer.value?.replaceChildren()
}

onMounted(async () => {
  try {
    await loadSpineWebcomponentsRuntime()
    await mountSpine()
  } catch (error) {
    status.value = `${selectedAsset.value.title} load failed`
    errorMessage.value = error instanceof Error ? error.message : 'Unknown spine-webcomponents error'
  }
})

onBeforeUnmount(() => {
  destroySpine()
})
</script>

<template>
  <section class="spine-preview-page">
    <div class="spine-preview-hero">
      <div class="spine-preview-copy">
        <p class="spine-preview-eyebrow">Spine 4.2 Runtime</p>
        <h1>{{ selectedAsset.title }}</h1>
        <p>
          This page renders <span>{{ selectedAsset.folderLabel }}</span> with
          <span>spine-webcomponents@4.2.119</span>.
        </p>
        <p v-if="availableAnimationsByLayer.length" class="spine-preview-debug-line">
          <template v-for="layer in availableAnimationsByLayer" :key="layer.id">
            {{ layer.title }}: <span>{{ layer.animations.join(', ') || 'Default pose' }}</span><br>
          </template>
        </p>

        <div class="spine-preview-actions spine-preview-actions--assets">
          <button
            v-for="asset in spinePreviewAssets"
            :key="asset.id"
            type="button"
            class="spine-preview-button spine-preview-button--asset"
            :class="{ 'spine-preview-button--active': selectedAssetId === asset.id }"
            @click="selectAsset(asset.id)"
          >
            {{ asset.title }}
          </button>
        </div>

        <div v-if="commonAnimations.length" class="spine-preview-actions spine-preview-actions--shared">
          <button
            v-for="animation in commonAnimations"
            :key="`all-layers-${animation}`"
            type="button"
            class="spine-preview-button"
            @click="playAnimationOnAllLayers(animation)"
          >
            Play {{ animation }} on all layers
          </button>
        </div>

        <div v-if="availableAnimationsByLayer.length" class="spine-preview-layer-controls">
          <div
            v-for="layer in availableAnimationsByLayer"
            :key="`controls-${layer.id}`"
            class="spine-preview-layer-control"
          >
            <strong>{{ layer.title }}</strong>
            <div class="spine-preview-actions spine-preview-actions--layer">
              <button
                type="button"
                class="spine-preview-button"
                :class="{ 'spine-preview-button--active': selectedAnimationsByLayer[layer.id] === '' }"
                @click="playLayerAnimation(layer.id, '')"
              >
                Default Pose
              </button>
              <button
                v-for="animation in layer.animations"
                :key="`${layer.id}-${animation}`"
                type="button"
                class="spine-preview-button"
                :class="{ 'spine-preview-button--active': selectedAnimationsByLayer[layer.id] === animation }"
                @click="playLayerAnimation(layer.id, animation)"
              >
                {{ animation }}
              </button>
            </div>
          </div>
        </div>

        <div class="spine-preview-actions spine-preview-actions--wallet-test">
          <button
            type="button"
            class="spine-preview-button spine-preview-button--wallet-test"
            :disabled="isTestingWalletRewardFly"
            @click="testWalletRewardFly"
          >
            <span class="spine-preview-button__coins" aria-hidden="true">
              <img src="/icons/icon-gc.webp" alt="" />
              <img src="/icons/icon-sc.webp" alt="" />
            </span>
            {{ isTestingWalletRewardFly ? 'Playing...' : 'Test Neon Coin Flight' }}
          </button>
        </div>
      </div>

      <div class="spine-preview-stage-wrap">
        <div ref="stageContainer" class="spine-preview-stage"></div>
        <div
          v-if="selectedAssetId === 'san-xuan-yi' && isReady"
          class="san-xuan-yi-card-hotspots"
          aria-label="Choose a gift card"
        >
          <button
            v-for="cardIndex in 3"
            :key="`san-xuan-yi-card-${cardIndex}`"
            type="button"
            class="san-xuan-yi-card-hotspot"
            :class="`san-xuan-yi-card-hotspot--${cardIndex}`"
            :aria-label="`Choose gift card ${cardIndex}`"
            @click="selectCard(cardIndex)"
          >
          </button>
        </div>
        <div v-if="!isReady || errorMessage" class="spine-preview-loading">
          <span class="spine-preview-spinner"></span>
          <strong>{{ status }}</strong>
          <small v-if="errorMessage">{{ errorMessage }}</small>
          <small v-if="debugInfo">{{ debugInfo }}</small>
          <small v-if="availableAnimations.length">Animations: {{ availableAnimations.join(', ') }}</small>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.spine-preview-page {
  min-height: calc(100vh - 72px);
  padding: clamp(18px, 3vw, 36px);
  color: #fff;
}

.spine-preview-hero {
  position: relative;
  display: grid;
  grid-template-columns: minmax(280px, 0.82fr) minmax(360px, 1.18fr);
  gap: clamp(22px, 4vw, 48px);
  min-height: min(760px, calc(100vh - 128px));
  overflow: clip;
  border: 1px solid rgba(255, 248, 108, 0.12);
  border-radius: 34px;
  background:
    radial-gradient(circle at 18% 18%, rgba(255, 199, 72, 0.22), transparent 34%),
    radial-gradient(circle at 76% 28%, rgba(164, 31, 253, 0.2), transparent 30%),
    linear-gradient(145deg, rgba(44, 31, 22, 0.96), rgba(11, 13, 19, 0.98));
  box-shadow:
    0 34px 90px rgba(0, 0, 0, 0.34),
    inset 0 1px 0 rgba(255, 255, 255, 0.09);
}

.spine-preview-hero::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    linear-gradient(90deg, rgba(255, 255, 255, 0.08), transparent 22%, transparent 76%, rgba(255, 255, 255, 0.04)),
    radial-gradient(circle at 72% 78%, rgba(255, 248, 108, 0.12), transparent 32%);
}

.spine-preview-copy {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: clamp(28px, 5vw, 58px);
}

.spine-preview-eyebrow {
  width: fit-content;
  margin: 0 0 14px;
  border-radius: 999px;
  background: rgba(255, 199, 72, 0.14);
  padding: 8px 13px;
  color: #fff86c;
  font-family: Orbitron, sans-serif;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.spine-preview-copy h1 {
  margin: 0;
  font-family: Orbitron, sans-serif;
  font-size: clamp(38px, 5.2vw, 76px);
  font-weight: 900;
  line-height: 0.95;
  letter-spacing: -0.06em;
}

.spine-preview-copy p:not(.spine-preview-eyebrow) {
  max-width: 520px;
  margin: 18px 0 0;
  color: rgba(255, 255, 255, 0.68);
  font-size: 15px;
  line-height: 1.7;
}

.spine-preview-copy span {
  color: #fff86c;
}

.spine-preview-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 30px;
}

.spine-preview-actions--assets {
  margin-top: 24px;
}

.spine-preview-actions--shared {
  margin-top: 18px;
}

.spine-preview-layer-controls {
  display: grid;
  gap: 12px;
  margin-top: 18px;
}

.spine-preview-layer-control {
  border: 1px solid rgba(217, 184, 255, 0.12);
  border-radius: 10px;
  padding: 12px;
  background: rgba(15, 10, 31, 0.42);
}

.spine-preview-layer-control > strong {
  display: block;
  color: rgba(255, 255, 255, 0.72);
  font-size: 12px;
  letter-spacing: 0;
}

.spine-preview-actions--layer {
  gap: 8px;
  margin-top: 9px;
}

.spine-preview-actions--wallet-test {
  margin-top: 18px;
}

.spine-preview-button {
  position: relative;
  overflow: hidden;
  min-height: 42px;
  border-radius: 999px;
  border: 1px solid rgba(217, 184, 255, 0.16);
  background: linear-gradient(180deg, rgba(164, 31, 253, 0.92), rgba(87, 0, 217, 0.96));
  padding: 0 17px;
  color: #fff;
  font-size: 12px;
  font-weight: 850;
  letter-spacing: -0.01em;
  transition: border-color 0.2s ease, filter 0.2s ease;
}

.spine-preview-button--asset {
  border-color: rgba(255, 248, 108, 0.16);
  background: linear-gradient(180deg, rgba(255, 210, 27, 0.92), rgba(210, 152, 0, 0.96));
  color: #211300;
}

.spine-preview-button--wallet-test {
  display: inline-flex;
  min-height: 46px;
  align-items: center;
  gap: 10px;
  border-color: rgba(126, 250, 255, 0.52);
  background: linear-gradient(103.24deg, rgba(0, 245, 255, 0.88) 0%, rgba(125, 61, 255, 0.92) 48%, rgba(255, 43, 214, 0.9) 100%);
  box-shadow:
    0 0 14px rgba(0, 245, 255, 0.18),
    0 0 18px rgba(255, 43, 214, 0.18),
    0 1px 2px rgba(255, 255, 255, 0.28) inset;
}

.spine-preview-button--wallet-test:disabled {
  cursor: wait;
  filter: saturate(0.72);
}

.spine-preview-button__coins {
  display: inline-flex;
  align-items: center;
}

.spine-preview-button__coins img {
  width: 22px;
  height: 22px;
  object-fit: contain;
}

.spine-preview-button__coins img + img {
  margin-left: -5px;
}

.spine-preview-button:hover {
  filter: brightness(1.08);
}

.spine-preview-button--active {
  border-color: rgba(255, 248, 108, 0.42);
  box-shadow: 0 0 24px rgba(255, 199, 72, 0.2);
}

.spine-preview-stage-wrap {
  position: sticky;
  top: 80px;
  align-self: start;
  height: min(680px, calc(100dvh - 112px));
  z-index: 1;
  min-height: 360px;
  margin: clamp(16px, 3vw, 34px);
  overflow: hidden;
  border-radius: 30px;
  background:
    radial-gradient(circle at 50% 48%, rgba(255, 248, 108, 0.14), transparent 32%),
    radial-gradient(circle at 50% 72%, rgba(164, 31, 253, 0.26), transparent 44%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.055), rgba(255, 255, 255, 0.02));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.08),
    inset 0 0 0 1px rgba(255, 255, 255, 0.06);
}

.spine-preview-stage {
  position: absolute;
  inset: 0;
  display: block;
}

.san-xuan-yi-card-hotspots {
  position: absolute;
  z-index: 4;
  inset: 0;
  pointer-events: none;
}

.san-xuan-yi-card-hotspot {
  position: absolute;
  display: grid;
  width: 22%;
  height: 27%;
  place-items: end center;
  padding: 0 0 4%;
  border: 1px solid transparent;
  border-radius: 12px;
  background: transparent;
  color: transparent;
  cursor: pointer;
  pointer-events: auto;
}

.san-xuan-yi-card-hotspot--1 { top: 43%; left: 17%; transform: rotate(-8deg); }
.san-xuan-yi-card-hotspot--2 { top: 41.5%; left: 39%; }
.san-xuan-yi-card-hotspot--3 { top: 43%; left: 61%; transform: rotate(8deg); }

.san-xuan-yi-card-hotspot:focus-visible {
  outline: 2px solid #fff86c;
  outline-offset: 3px;
}

.spine-preview-stage :deep(.spine-preview-overlay),
.spine-preview-stage :deep(spine-skeleton) {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}

.spine-preview-stage :deep(.spine-preview-overlay) {
  z-index: 1;
}

.spine-preview-stage :deep(spine-skeleton) {
  z-index: 2;
}

.spine-preview-stage :deep(canvas) {
  display: block;
  width: 100% !important;
  height: 100% !important;
}

.spine-preview-loading {
  position: absolute;
  inset: 0;
  z-index: 5;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  background: rgba(9, 10, 15, 0.62);
  color: rgba(255, 255, 255, 0.82);
  text-align: center;
}

.spine-preview-loading small {
  max-width: min(420px, 82%);
  color: rgba(255, 121, 121, 0.9);
  line-height: 1.5;
}

.spine-preview-debug-line {
  word-break: break-word;
}

.spine-preview-spinner {
  width: 34px;
  height: 34px;
  border: 3px solid rgba(255, 255, 255, 0.14);
  border-top-color: #fff86c;
  border-radius: 999px;
  animation: spine-preview-spin 0.8s linear infinite;
}

@keyframes spine-preview-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 900px) {
  .spine-preview-hero {
    grid-template-columns: 1fr;
  }

  .spine-preview-copy {
    padding-bottom: 6px;
  }

  .spine-preview-stage-wrap {
    position: relative;
    top: auto;
    min-height: 520px;
  }
}

@media (max-width: 1000px) {
  .spine-preview-page {
    padding: 12px;
  }

  .spine-preview-hero {
    border-radius: 26px;
  }

  .spine-preview-stage-wrap {
    min-height: 430px;
    margin: 12px;
    border-radius: 22px;
  }
}
</style>
