import { resolveBrandByHostname } from '~~/app/config/brands'

export default defineEventHandler((event) => {
  const brand = resolveBrandByHostname(getRequestURL(event, { xForwardedHost: true }).hostname)

  setHeader(event, 'content-type', 'application/manifest+json; charset=utf-8')
  setHeader(event, 'cache-control', 'public, max-age=300, must-revalidate')
  setHeader(event, 'vary', 'Host')

  return {
    name: brand.fullName,
    short_name: brand.name,
    description: brand.meta.description,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: brand.meta.backgroundColor,
    theme_color: brand.meta.themeColor,
    icons: [
      { src: brand.assets.pwaIcon192, sizes: '192x192', type: brand.assets.pwaIcon192.endsWith('.webp') ? 'image/webp' : 'image/png', purpose: 'any' },
      { src: brand.assets.pwaIcon512, sizes: '512x512', type: brand.assets.pwaIcon512.endsWith('.webp') ? 'image/webp' : 'image/png', purpose: 'any' },
    ],
  }
})
