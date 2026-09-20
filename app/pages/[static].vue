<script setup lang="ts">
import gameStatementMarkdown from '~/content/legal/game-statement.md?raw'
import privacyMarkdown from '~/content/legal/privacy.md?raw'
import responsibleMarkdown from '~/content/legal/responsible.md?raw'
import sweepstakesRulesMarkdown from '~/content/legal/sweepstakes-rules.md?raw'
import termsMarkdown from '~/content/legal/terms.md?raw'
import { applyBrandTokens } from '~/config/brands'

definePageMeta({ layout: 'default' })

const route = useRoute()
const brand = useBrand()

type StaticPageConfig = {
  description: string
  eyebrow: string
  markdown?: string
  title: string
}

const staticPages: Record<string, StaticPageConfig> = {
  about: {
    eyebrow: 'Company',
    title: 'About Us',
    description: brand.copy.staticPages.aboutDescription,
  },
  affiliate: {
    eyebrow: 'Community',
    title: 'Affiliate',
    description: 'Affiliate program details are coming soon.',
  },
  blog: {
    eyebrow: 'Community',
    title: 'Blog',
    description: 'News, product notes, and event updates will live here.',
  },
  'bonus-terms': {
    eyebrow: 'Legal',
    title: 'Bonus Terms',
    description: 'Bonus rules and promotion terms are being finalized.',
  },
  careers: {
    eyebrow: 'Company',
    title: 'Careers',
    description: 'Open roles and team information will be published here.',
  },
  challenges: {
    eyebrow: 'Games',
    title: 'Challenges',
    description: 'Challenge missions are being prepared.',
  },
  contact: {
    eyebrow: 'Support',
    title: 'Contact Us',
    description: 'Support contact options are coming soon.',
  },
  faq: {
    eyebrow: 'Support',
    title: 'FAQ',
    description: 'Frequently asked questions are being organized.',
  },
  'game-statement': {
    eyebrow: 'Legal',
    title: 'Game Statement',
    description: 'Game availability, eligibility, and restricted territory information.',
    markdown: gameStatementMarkdown,
  },
  help: {
    eyebrow: 'Support',
    title: 'Help Center',
    description: 'Help articles and player guides are being prepared.',
  },
  privacy: {
    eyebrow: 'Legal',
    title: 'Privacy Policy',
    description: brand.copy.staticPages.privacyDescription,
    markdown: privacyMarkdown,
  },
  responsible: {
    eyebrow: 'Legal',
    title: 'Responsible Gaming',
    description: 'Resources and tools that support safe, balanced, and responsible play.',
    markdown: responsibleMarkdown,
  },
  'sweepstakes-rules': {
    eyebrow: 'Legal',
    title: 'Sweepstakes Rules',
    description: 'Official sweepstakes rules, eligibility requirements, prizes, and redemption terms.',
    markdown: sweepstakesRulesMarkdown,
  },
  terms: {
    eyebrow: 'Legal',
    title: 'Terms of Service',
    description: brand.copy.staticPages.termsDescription,
    markdown: termsMarkdown,
  },
}

const slug = computed(() => {
  const value = route.params.static
  return Array.isArray(value) ? value[0] || '' : String(value || '')
})

const page = computed(() => staticPages[slug.value])
const legalDocument = computed(() => page.value?.markdown ? parseLegalMarkdown(applyBrandTokens(page.value.markdown, brand)) : null)
const activeSectionId = ref('overview')
const legalNavRef = ref<HTMLElement | null>(null)
let legalScrollFrame: number | null = null
let legalScrollAnimation: number | null = null
let clickedSectionOverrideId: string | null = null

if (!page.value) {
  throw createError({ statusCode: 404, statusMessage: 'Page not found' })
}

useSeoMeta({
  title: () => `${page.value?.title || 'Page'} | ${brand.name}`,
  description: () => page.value?.description || '',
})

function getSectionTopOffset() {
  if (!import.meta.client) return 104

  const nav = legalNavRef.value
  if (window.innerWidth < 1024 && nav) {
    const stickyTop = Number.parseFloat(window.getComputedStyle(nav).top) || 0
    return stickyTop + nav.offsetHeight + 16
  }

  return 88
}

function animateLegalScroll(targetTop: number, onComplete: () => void) {
  if (legalScrollAnimation !== null) window.cancelAnimationFrame(legalScrollAnimation)

  const scrollingElement = document.scrollingElement as HTMLElement | null
  if (!scrollingElement) {
    window.scrollTo(0, targetTop)
    onComplete()
    return
  }

  const startTop = scrollingElement.scrollTop
  const distance = targetTop - startTop
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduceMotion || Math.abs(distance) < 2) {
    scrollingElement.scrollTop = targetTop
    onComplete()
    return
  }

  const root = document.documentElement
  const startTime = window.performance.now()
  const duration = 360
  root.classList.add('legal-anchor-scrolling')

  const step = (time: number) => {
    const progress = Math.min(1, (time - startTime) / duration)
    const easedProgress = 1 - Math.pow(1 - progress, 3)
    scrollingElement.scrollTop = startTop + distance * easedProgress

    if (progress < 1) {
      legalScrollAnimation = window.requestAnimationFrame(step)
      return
    }

    legalScrollAnimation = null
    root.classList.remove('legal-anchor-scrolling')
    onComplete()
  }

  legalScrollAnimation = window.requestAnimationFrame(step)
}

function scrollToSection(id: string) {
  activeSectionId.value = id
  clickedSectionOverrideId = id

  const section = document.getElementById(id)
  if (!section) return

  const target = section.querySelector<HTMLElement>('.legal-section__title') || section
  const isLastSection = legalDocument.value?.sections.at(-1)?.id === id
  const targetTop = isLastSection
    ? document.documentElement.scrollHeight - window.innerHeight
    : window.scrollY + target.getBoundingClientRect().top - getSectionTopOffset()
  animateLegalScroll(Math.max(0, targetTop), () => {
    activeSectionId.value = id
  })
}

function releaseClickedSectionOverride() {
  clickedSectionOverrideId = null
}

function handleLegalNavigationKey(event: KeyboardEvent) {
  if (['ArrowDown', 'ArrowUp', 'End', 'Home', 'PageDown', 'PageUp', ' '].includes(event.key)) {
    releaseClickedSectionOverride()
  }
}

async function keepActiveNavLinkVisible() {
  await nextTick()
  if (!import.meta.client) return

  const nav = legalNavRef.value
  const activeLink = nav?.querySelector<HTMLElement>('.legal-nav__link--active')
  if (!nav || !activeLink) return

  const linkRect = activeLink.getBoundingClientRect()
  const edgePadding = 12

  if (window.innerWidth < 1024) {
    const links = nav.querySelector<HTMLElement>('.legal-nav__links')
    if (!links) return

    const linksRect = links.getBoundingClientRect()
    if (linkRect.left < linksRect.left + edgePadding) {
      links.scrollLeft -= linksRect.left + edgePadding - linkRect.left
    } else if (linkRect.right > linksRect.right - edgePadding) {
      links.scrollLeft += linkRect.right - linksRect.right + edgePadding
    }
    return
  }

  const navRect = nav.getBoundingClientRect()
  if (linkRect.top < navRect.top + edgePadding) {
    nav.scrollTop -= navRect.top + edgePadding - linkRect.top
  } else if (linkRect.bottom > navRect.bottom - edgePadding) {
    nav.scrollTop += linkRect.bottom - navRect.bottom + edgePadding
  }
}

function updateActiveLegalSection() {
  if (!import.meta.client || !legalDocument.value) return

  const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-legal-section]'))
  if (!sections.length) return

  const article = document.querySelector<HTMLElement>('.legal-document')
  const articleRect = article?.getBoundingClientRect()
  const isLegalBottomVisible = Boolean(articleRect && articleRect.bottom <= window.innerHeight + 1)

  if (clickedSectionOverrideId) {
    activeSectionId.value = clickedSectionOverrideId
    return
  }

  if (isLegalBottomVisible) {
    activeSectionId.value = sections[sections.length - 1]?.id || activeSectionId.value
    return
  }

  const activationLine = getSectionTopOffset() + 1
  let activeSection = sections[0]

  for (const section of sections) {
    const heading = section.querySelector<HTMLElement>('.legal-section__title')
    const sectionTop = heading?.getBoundingClientRect().top ?? section.getBoundingClientRect().top
    if (sectionTop > activationLine) break
    activeSection = section
  }

  if (activeSection?.id) activeSectionId.value = activeSection.id
}

function handleLegalScroll() {
  if (legalScrollFrame !== null) return
  legalScrollFrame = window.requestAnimationFrame(() => {
    legalScrollFrame = null
    updateActiveLegalSection()
  })
}

watch(legalDocument, async (document) => {
  activeSectionId.value = document?.sections[0]?.id || 'overview'
  await nextTick()
  updateActiveLegalSection()
}, { immediate: true })

watch(activeSectionId, keepActiveNavLinkVisible)

onMounted(() => {
  window.addEventListener('scroll', handleLegalScroll, { passive: true })
  window.addEventListener('resize', handleLegalScroll, { passive: true })
  window.addEventListener('wheel', releaseClickedSectionOverride, { passive: true })
  window.addEventListener('touchstart', releaseClickedSectionOverride, { passive: true })
  window.addEventListener('keydown', handleLegalNavigationKey)
  updateActiveLegalSection()
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', handleLegalScroll)
  window.removeEventListener('resize', handleLegalScroll)
  window.removeEventListener('wheel', releaseClickedSectionOverride)
  window.removeEventListener('touchstart', releaseClickedSectionOverride)
  window.removeEventListener('keydown', handleLegalNavigationKey)
  if (legalScrollFrame !== null) window.cancelAnimationFrame(legalScrollFrame)
  if (legalScrollAnimation !== null) window.cancelAnimationFrame(legalScrollAnimation)
  document.documentElement.classList.remove('legal-anchor-scrolling')
})
</script>

<template>
  <section v-if="legalDocument" class="legal-page min-h-[calc(100vh-72px)] px-4 py-6 lg:px-6 lg:py-10">
    <div class="legal-layout app-content-shell grid items-start gap-4 lg:grid-cols-[270px_minmax(0,1fr)] lg:gap-7">
      <nav
        ref="legalNavRef"
        class="legal-nav lg:sticky lg:top-[128px]"
        aria-label="On this page"
      >
        <p class="legal-nav__title">On this page</p>
        <div class="legal-nav__links">
          <button
            v-for="section in legalDocument.sections"
            :key="section.id"
            type="button"
            :data-legal-target="section.id"
            class="legal-nav__link"
            :class="{ 'legal-nav__link--active': activeSectionId === section.id }"
            :title="section.title"
            @click="scrollToSection(section.id)"
          >
            {{ section.title }}
          </button>
        </div>
      </nav>

      <article class="legal-document">
        <section
          v-for="(section, sectionIndex) in legalDocument.sections"
          :id="section.id"
          :key="section.id"
          class="legal-section"
          data-legal-section
        >
          <h1 v-if="sectionIndex === 0" class="legal-section__title legal-section__title--primary">
            {{ section.title }}
          </h1>
          <h2 v-else class="legal-section__title">
            {{ section.title }}
          </h2>

          <template v-for="(block, blockIndex) in section.blocks" :key="`${section.id}-${blockIndex}`">
            <p v-if="block.type === 'paragraph'" class="legal-copy" :class="{ 'legal-copy--meta': block.meta }">
              <template v-for="(token, tokenIndex) in block.content" :key="tokenIndex">
                <strong v-if="token.type === 'strong'">{{ token.text }}</strong>
                <a v-else-if="token.type === 'link'" :href="token.href" target="_blank" rel="noopener noreferrer">{{ token.text }}</a>
                <template v-else>{{ token.text }}</template>
              </template>
            </p>

            <component :is="block.type === 'ordered-list' ? 'ol' : 'ul'" v-else class="legal-list" :class="{ 'legal-list--ordered': block.type === 'ordered-list' }">
              <li v-for="(item, itemIndex) in block.items" :key="itemIndex">
                <template v-for="(token, tokenIndex) in item" :key="tokenIndex">
                  <strong v-if="token.type === 'strong'">{{ token.text }}</strong>
                  <a v-else-if="token.type === 'link'" :href="token.href" target="_blank" rel="noopener noreferrer">{{ token.text }}</a>
                  <template v-else>{{ token.text }}</template>
                </template>
              </li>
            </component>
          </template>
        </section>
      </article>
    </div>
  </section>

  <section v-else class="static-page min-h-[calc(100vh-72px)] px-4 py-10 lg:px-6 lg:py-14">
    <div class="static-page__panel mx-auto flex max-w-[760px] flex-col items-center px-6 py-12 text-center lg:px-10 lg:py-16">
      <p class="static-page__eyebrow">
        {{ page?.eyebrow || '' }}
      </p>
      <h1 class="static-page__title mt-3">
        {{ page?.title || '' }}
      </h1>
      <p class="static-page__description mt-4 max-w-[520px]">
        {{ page?.description || '' }}
      </p>
      <NuxtLink
        to="/"
        class="static-page__back mt-8 inline-flex h-11 items-center justify-center px-6"
      >
        Back to Lobby
      </NuxtLink>
    </div>
  </section>
</template>

<style scoped>
.legal-page,
.static-page {
  width: 100%;
  min-width: 0;
  color: var(--nova-text);
  font-family: var(--font-body);
}

.legal-page { scroll-behavior: smooth; }

:global(html.legal-anchor-scrolling) { scroll-behavior: auto !important; }

.legal-layout {
  grid-template-columns: minmax(0, 1fr);
  width: 100%;
  min-width: 0;
}

.legal-nav,
.legal-document {
  min-width: 0;
  border: 1px solid transparent;
  border-radius: 8px;
  background:
    linear-gradient(108deg, rgba(7, 18, 38, 0.86), rgba(17, 13, 45, 0.78)) padding-box,
    linear-gradient(103.24deg, rgba(0, 245, 255, 0.38), rgba(125, 61, 255, 0.3) 52%, rgba(255, 43, 214, 0.34)) border-box;
  box-shadow: 0 18px 46px rgba(0, 0, 0, 0.2);
  backdrop-filter: blur(18px);
}

.legal-nav {
  z-index: 4;
  padding: 10px;
}

.legal-nav__title {
  padding: 10px 12px 8px;
  color: rgba(143, 155, 191, 0.9);
  font-family: var(--font-subheading);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0;
  text-transform: uppercase;
}

.legal-nav__links {
  display: flex;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: none;
}

.legal-nav__links::-webkit-scrollbar { display: none; }

.legal-nav__link {
  display: block;
  flex: 0 0 auto;
  max-width: 230px;
  padding: 10px 12px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: rgba(196, 207, 235, 0.68);
  cursor: pointer;
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.35;
  text-align: left;
  text-decoration: none;
  transition: background 160ms ease, color 160ms ease, box-shadow 160ms ease;
}

.legal-nav__link:hover { color: #fff; }
.legal-nav__link--active {
  border: 1px solid rgba(140, 242, 255, 0.56);
  background: linear-gradient(90deg, rgba(8, 199, 255, 0.42), rgba(97, 51, 255, 0.42) 55%, rgba(255, 20, 173, 0.44));
  color: #fff;
  box-shadow: 0 0 10px rgba(255, 20, 173, 0.16), inset 0 1px 1px rgba(255, 255, 255, 0.12);
}

.legal-document {
  min-width: 0;
  padding: 26px 22px 38px;
}

.legal-section {
  scroll-margin-top: 104px;
  padding-top: 34px;
}

.legal-section:first-child { padding-top: 0; }

.legal-section__title {
  position: relative;
  margin: 0 0 18px;
  color: #fff;
  font-family: var(--font-subheading);
  font-size: 22px;
  font-weight: 600;
  letter-spacing: 0;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.legal-section__title--primary {
  margin-bottom: 12px;
  font-size: 30px;
  font-weight: 700;
}

.legal-section__title--primary::after {
  display: block;
  width: 72px;
  height: 3px;
  margin-top: 16px;
  border-radius: 2px;
  background: var(--nova-gradient-primary);
  content: '';
}

.legal-copy,
.legal-list {
  margin: 0 0 16px;
  color: rgba(196, 207, 235, 0.72);
  font-size: 15px;
  line-height: 1.72;
  overflow-wrap: anywhere;
}

.legal-copy--meta {
  margin-bottom: 28px;
  color: #7efaff;
  font-size: 14px;
  font-weight: 700;
}

.legal-copy strong,
.legal-list strong { color: rgba(255, 255, 255, 0.94); font-weight: 700; }
.legal-copy a,
.legal-list a { color: #7efaff; text-decoration: underline; text-decoration-color: rgba(126, 250, 255, 0.45); text-underline-offset: 3px; }

.legal-list {
  padding-left: 22px;
  list-style: disc;
}

.legal-list--ordered { list-style: decimal; }
.legal-list li { margin-bottom: 8px; padding-left: 3px; }
.legal-list li::marker { color: #7efaff; font-weight: 700; }

.static-page__panel {
  border: 1px solid transparent;
  border-radius: 8px;
  background:
    linear-gradient(108deg, rgba(7, 18, 38, 0.86), rgba(17, 13, 45, 0.78)) padding-box,
    linear-gradient(103.24deg, rgba(0, 245, 255, 0.38), rgba(125, 61, 255, 0.3) 52%, rgba(255, 43, 214, 0.34)) border-box;
  box-shadow: 0 22px 60px rgba(0, 0, 0, 0.24);
  backdrop-filter: blur(18px);
}

.static-page__eyebrow {
  color: #7efaff;
  font-family: var(--font-subheading);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0;
  text-transform: uppercase;
}

.static-page__title {
  color: #fff;
  font-family: var(--font-subheading);
  font-size: 32px;
  font-weight: 700;
  letter-spacing: 0;
  line-height: 1.2;
}

.static-page__description {
  color: rgba(196, 207, 235, 0.72);
  font-size: 15px;
  line-height: 1.65;
}

.static-page__back {
  border: 1px solid rgba(140, 242, 255, 0.7);
  border-radius: 8px;
  background: var(--nova-gradient-primary);
  box-shadow: 0 2px 14px rgba(166, 51, 255, 0.28);
  color: #fff;
  font-size: 13px;
  font-weight: 500;
  transition: filter 160ms ease, transform 160ms ease;
}

.static-page__back:hover { filter: brightness(1.07); transform: translateY(-1px); }

@media (min-width: 1024px) {
  .legal-layout { grid-template-columns: 270px minmax(0, 1fr); }

  .legal-nav {
    max-height: calc(100vh - 112px);
    padding: 12px;
    overflow-y: auto;
  }

  .legal-nav__links { display: block; overflow: visible; }
  .legal-nav__link { max-width: none; margin-bottom: 3px; }
  .legal-document { padding: 42px 48px 56px; }
  .legal-section { padding-top: 50px; }
  .legal-section__title { font-size: 24px; }
  .legal-section__title--primary { font-size: 34px; }
  .legal-copy,
  .legal-list { font-size: 16px; }
}

@media (max-width: 1023px) {
  .legal-nav { position: sticky; top: 88px; }
  .legal-nav__title { display: none; }
  .legal-nav__link { max-width: none; font-size: 12px; white-space: nowrap; }
  .legal-document { border-radius: 8px; }
  .legal-section { scroll-margin-top: 180px; }
}

@media (max-width: 1000px) {
  .legal-nav { top: 44px; }
  .legal-section { scroll-margin-top: 164px; }
  .legal-section__title { font-size: 18px; }
  .legal-section__title--primary { font-size: 24px; }
  .legal-copy,
  .legal-list { font-size: 13px; }
  .legal-copy--meta { font-size: 12px; }
  .legal-document { padding: 24px 18px 34px; }
  .static-page__title { font-size: 28px; }
}
</style>
