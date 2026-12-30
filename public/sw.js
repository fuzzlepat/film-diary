const cacheName = 'film-diary-offline-v1'
const offlinePage = '/offline.html'

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.add(offlinePage)))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('film-diary-offline-') && key !== cacheName)
      .map(key => caches.delete(key)),
  )))
})

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.mode !== 'navigate' || url.origin !== self.location.origin || url.pathname !== '/') return

  // Keep the diary, authentication callbacks, and shared lists out of the service worker cache.
  event.respondWith(fetch(request).catch(async () => {
    return await (await caches.open(cacheName)).match(offlinePage) ?? Response.error()
  }))
})
