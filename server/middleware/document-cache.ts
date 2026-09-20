export default defineEventHandler((event) => {
  const accept = getHeader(event, 'accept') || ''
  if (!accept.includes('text/html')) return

  setHeader(event, 'cache-control', 'no-cache, no-store, must-revalidate')
})
