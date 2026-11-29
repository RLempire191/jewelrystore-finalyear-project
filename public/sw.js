const CACHE_NAME = 'lumina-app-shell-v2'
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/pwa-192.png',
  '/pwa-512.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME)
      await cache.addAll(APP_SHELL)

      const indexResponse = await fetch('/index.html', { cache: 'no-store' })
      if (!indexResponse.ok) throw new Error('Unable to download the app shell.')

      await cache.put('/index.html', indexResponse.clone())
      const html = await indexResponse.text()
      const builtAssetUrls = [...html.matchAll(/(?:src|href)="([^"]+(?:\.js|\.css)[^"]*)"/g)]
        .map((match) => match[1])
        .filter((url) => url.startsWith('/'))

      await Promise.all(
        [...new Set(builtAssetUrls)].map(async (url) => {
          const response = await fetch(url, { cache: 'no-store' })
          if (response.ok) await cache.put(url, response)
        }),
      )

      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('lumina-app-shell-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)

  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME)
            await cache.put('/index.html', response.clone())
          }
          return response
        })
        .catch(async () => (await caches.match('/index.html')) ?? Response.error()),
    )
    return
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ??
          fetch(request).then(async (response) => {
            if (response.ok) {
              const cache = await caches.open(CACHE_NAME)
              await cache.put(request, response.clone())
            }
            return response
          }),
      ),
    )
  }
})
