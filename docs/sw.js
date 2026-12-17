// Retire the old offline shell on the next update. Keep saved islands and preferences.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', event => event.waitUntil((async () => {
  await caches.delete('cocoa-empire-mobile-v1')
  await self.registration.unregister()
})()))
