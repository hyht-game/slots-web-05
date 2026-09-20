const CACHE_PREFIXES = ['hyht-', 'spinbison-']

self.addEventListener('install', event => {
  self.skipWaiting()
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => CACHE_PREFIXES.some(prefix => key.startsWith(prefix)))
          .map(key => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  )
})
