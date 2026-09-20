// https://nuxt.com/docs/api/configuration/nuxt-config
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { Features, browserslistToTargets, transform as transformCss } from 'lightningcss'
import type { TopGameLocalAssetManifest } from './app/types/top-games'

const TOP_GAME_IMAGE_EXTENSIONS = new Set(['.avif', '.jpeg', '.jpg', '.png', '.webp'])
const VERSIONED_PUBLIC_IMAGE_EXTENSIONS = new Set(['.avif', '.gif', '.ico', '.jpeg', '.jpg', '.png', '.svg', '.webp'])
const VERSIONED_PUBLIC_ASSET_PATTERN = /(["'`])(\/(?:images|icons|brands|top_games)\/[^"'`\r\n?#]+?\.(?:avif|gif|ico|jpe?g|png|svg|webp))(?:\?[^"'`\r\n]*)?\1/gi
const publicAssetVersionCache = new Map<string, string>()
const TOP_GAME_ANIMATION_BY_ID: Record<string, string> = {
  '11060': 'animation',
  '11075': 'animation',
  '11079': 'animation',
  '11081': 'animation',
  '11084': 'animation',
  '11085': 'animation',
  '11086': 'animation',
  '20001': 'animation',
}

function versionPublicAssetUrl(url: string) {
  const pathname = url.split(/[?#]/, 1)[0]
  if (!pathname?.startsWith('/')) return url
  if (!VERSIONED_PUBLIC_IMAGE_EXTENSIONS.has(extname(pathname).toLowerCase())) return url

  const cachedVersion = publicAssetVersionCache.get(pathname)
  if (cachedVersion) return `${pathname}?v=${cachedVersion}`

  const publicRoot = resolve(process.cwd(), 'public')
  const filePath = resolve(publicRoot, `.${pathname}`)
  if (!filePath.startsWith(`${publicRoot}/`) || !existsSync(filePath)) return url

  const version = createHash('sha256').update(readFileSync(filePath)).digest('hex').slice(0, 10)
  publicAssetVersionCache.set(pathname, version)
  return `${pathname}?v=${version}`
}

function createPublicAssetUrl(...segments: string[]) {
  return versionPublicAssetUrl(`/${segments.map(segment => encodeURIComponent(segment)).join('/')}`)
}

function createPublicAssetVersionPlugin() {
  return {
    name: 'version-public-image-assets',
    enforce: 'pre' as const,
    transform(code: string, id: string) {
      if (!/\.(?:css|js|mjs|ts|tsx|vue)(?:\?|$)/.test(id)) return

      const transformed = code.replace(VERSIONED_PUBLIC_ASSET_PATTERN, (match, quote: string, url: string) => {
        const versionedUrl = versionPublicAssetUrl(url)
        return versionedUrl === url ? match : `${quote}${versionedUrl}${quote}`
      })

      return transformed === code ? undefined : { code: transformed, map: null }
    },
  }
}

function createTopGameAssetManifest() {
  const root = resolve(process.cwd(), 'public/top_games')
  const manifest: TopGameLocalAssetManifest = {}
  if (!existsSync(root)) return manifest

  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (entry.isFile()) {
      const extension = extname(entry.name).toLowerCase()
      const gameId = entry.name.slice(0, -extension.length)
      if (!/^\d+$/.test(gameId) || !TOP_GAME_IMAGE_EXTENSIONS.has(extension)) continue
      manifest[gameId] = {
        ...manifest[gameId],
        posterUrl: createPublicAssetUrl('top_games', entry.name),
      }
      continue
    }

    if (!entry.isDirectory() || !/^\d+$/.test(entry.name)) continue
    const gameId = entry.name
    const files = readdirSync(join(root, gameId), { withFileTypes: true })
      .filter(file => file.isFile())
      .map(file => file.name)
      .sort((left, right) => left.localeCompare(right))
    const atlasFile = files.find(file => extname(file).toLowerCase() === '.atlas')
    const skeletonFile = files.find(file => ['.json', '.skel'].includes(extname(file).toLowerCase()))
    manifest[gameId] = {
      ...manifest[gameId],
      ...(TOP_GAME_ANIMATION_BY_ID[gameId] ? { animation: TOP_GAME_ANIMATION_BY_ID[gameId] } : {}),
      ...(atlasFile ? { atlasUrl: createPublicAssetUrl('top_games', gameId, atlasFile) } : {}),
      ...(skeletonFile ? { skeletonUrl: createPublicAssetUrl('top_games', gameId, skeletonFile) } : {}),
    }
  }

  return manifest
}

function trimTrailingSlash(value: string) {
  return value.replace(/\/+$/, '')
}

function createApiProxyRouteRules() {
  const apiProxyTarget = process.env.NUXT_API_PROXY_TARGET || 'https://api.zzdyu.com'
  const adminProxyTarget = process.env.NUXT_ADMIN_API_PROXY_TARGET || apiProxyTarget
  const authProxyTarget = process.env.NUXT_AUTH_API_PROXY_TARGET || apiProxyTarget
  const gameProxyTarget = process.env.NUXT_GAME_API_PROXY_TARGET || apiProxyTarget

  return {
    ...(adminProxyTarget
      ? { '/admin/v1/**': { proxy: `${trimTrailingSlash(adminProxyTarget)}/admin/v1/**` } }
      : {}),
    ...(authProxyTarget
      ? { '/auth/v1/**': { proxy: `${trimTrailingSlash(authProxyTarget)}/auth/v1/**` } }
      : {}),
    ...(gameProxyTarget
      ? { '/game/v1/**': { proxy: `${trimTrailingSlash(gameProxyTarget)}/game/v1/**` } }
      : {}),
  }
}

const CACHE_DOCUMENT_REVALIDATE = 'no-cache, no-store, must-revalidate'
const CACHE_STATIC_ASSET_SHORT = 'public, max-age=0, must-revalidate'
const CACHE_STATIC_ASSET_IMMUTABLE = 'public, max-age=31536000, immutable'
const ENABLE_SOURCE_MAPS = process.env.NUXT_ENABLE_SOURCE_MAPS === '1'
const LEGACY_CSS_TARGETS = browserslistToTargets([
  'Chrome >= 99',
  'Safari >= 15.4',
  'iOS >= 15.4',
])

function createLegacyCssVitePlugin() {
  const transformLegacyCss = (css: string, filename: string) => transformCss({
    code: Buffer.from(css),
    filename,
    include: Features.Nesting | Features.MediaQueries,
    minify: false,
    targets: LEGACY_CSS_TARGETS,
  }).code.toString()

  return {
    name: 'legacy-css-development-transform',
    enforce: 'post' as const,
    apply: 'serve' as const,
    transform(code: string, id: string) {
      if (!/\.css(?:\?|$)|&lang\.css/.test(id)) return

      const filename = id.split('?', 1)[0] || 'style.css'
      const viteCssMatch = code.match(/const __vite__css = ("(?:[^"\\]|\\.)*")/s)
      const viteCssLiteral = viteCssMatch?.[1]

      if (viteCssMatch && viteCssLiteral) {
        const css = JSON.parse(viteCssLiteral) as string
        const transformedCss = transformLegacyCss(css, filename)
        if (transformedCss === css) return

        const transformedModule = code.replace(
          viteCssMatch[0],
          `const __vite__css = ${JSON.stringify(transformedCss)}`,
        )

        return { code: transformedModule, map: null }
      }

      const transformed = transformLegacyCss(code, filename)

      return transformed === code ? undefined : { code: transformed, map: null }
    },
  }
}

export default defineNuxtConfig({
  appConfig: {
    topGameAssets: createTopGameAssetManifest(),
  },
  watch: ['public/top_games/**'],
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  sourcemap: {
    client: ENABLE_SOURCE_MAPS,
    server: ENABLE_SOURCE_MAPS,
  },

  modules: ['@nuxtjs/google-fonts'],

  runtimeConfig: {
    chatwootBrand: process.env.CHATWOOT_BRAND || '',
    chatwootEnvironment: process.env.CHATWOOT_ENVIRONMENT || '',
    chatwootHmacToken: process.env.CHATWOOT_HMAC_TOKEN || '',
    public: {
      vconsoleEnabled: process.env.NUXT_PUBLIC_VCONSOLE_ENABLED || 'false',
      adminApiBaseUrl: process.env.NUXT_PUBLIC_ADMIN_API_BASE_URL || '',
      apiBaseUrl: process.env.NUXT_PUBLIC_API_BASE_URL || 'https://api.zzdyu.com',
      authApiBaseUrl: process.env.NUXT_PUBLIC_AUTH_API_BASE_URL || '',
      authPkg: process.env.NUXT_PUBLIC_AUTH_PKG || 'test.com',
      chatwootBaseUrl: process.env.NUXT_PUBLIC_CHATWOOT_BASE_URL || '',
      chatwootWebsiteToken: process.env.NUXT_PUBLIC_CHATWOOT_WEBSITE_TOKEN || '',
      configBaseUrl: process.env.NUXT_PUBLIC_CONFIG_BASE_URL || 'https://assets.zzdyu.com/dev/config/',
      gameApiBaseUrl: process.env.NUXT_PUBLIC_GAME_API_BASE_URL || '',
      googleClientId: process.env.NUXT_PUBLIC_GOOGLE_CLIENT_ID || '',
      imageBaseUrl: process.env.NUXT_PUBLIC_IMAGE_BASE_URL || 'https://assets.zzdyu.com/images/',
    },
  },

  routeRules: {
    ...createApiProxyRouteRules(),
    '/images/**': {
      headers: {
        'cache-control': CACHE_STATIC_ASSET_SHORT,
      },
    },
    '/icons/**': {
      headers: {
        'cache-control': CACHE_STATIC_ASSET_SHORT,
      },
    },
    '/spine/**': {
      headers: {
        'cache-control': CACHE_STATIC_ASSET_SHORT,
      },
    },
    '/brands/**': {
      headers: {
        'cache-control': CACHE_STATIC_ASSET_SHORT,
      },
    },
    '/top_games/**': {
      headers: {
        'cache-control': CACHE_STATIC_ASSET_SHORT,
      },
    },
    '/sw.js': {
      headers: {
        'cache-control': CACHE_DOCUMENT_REVALIDATE,
      },
    },
    '/fonts/**': {
      headers: {
        'cache-control': CACHE_STATIC_ASSET_IMMUTABLE,
      },
    },
    '/vendor/spine/**': {
      headers: {
        'cache-control': CACHE_STATIC_ASSET_IMMUTABLE,
      },
    },
  },

  css: ['~/assets/css/main.css', '~/assets/css/phiboss-theme.css', '~/assets/css/phiboss-dialogs.css', '~/assets/css/phiboss-panel-art.css', '~/assets/css/mobile-home-design.css', '~/assets/css/game-play-theme.css'],

  postcss: {
    plugins: {
      './build/postcss-dvh-fallback.mjs': {},
    },
  },

  imports: {
    dirs: [
      'api',
      'composables',
    ],
  },

  components: {
    dirs: [
      {
        path: '~/components',
        pathPrefix: false,
      },
    ],
  },

  googleFonts: {
    families: {
      Montserrat: [400, 500, 600, 700, 800, 900],
      Orbitron: [400, 500, 600, 700, 800, 900],
    },
    display: 'swap',
    preload: true,
  },

  vite: {
    build: {
      cssTarget: ['chrome99', 'safari15.4'],
      rolldownOptions: {
        checks: {
          pluginTimings: false,
        },
      },
      target: ['chrome99', 'safari15.4'],
    },
    plugins: [
      createPublicAssetVersionPlugin(),
      (await import('@tailwindcss/vite')).default(),
      createLegacyCssVitePlugin(),
    ],
  },

  app: {
    head: {
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, maximum-scale=5, user-scalable=yes, viewport-fit=cover' },
        { 'http-equiv': 'imagetoolbar', content: 'no' },
      ],
      script: [
        {
          key: 'pwa-install-capture',
          tagPosition: 'head',
          src: '/pwa-install-capture.js',
        },
      ],
    },
  },
})
