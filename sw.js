// Only cache this game's public static resources. Saves live in localStorage.
const cacheName = 'cocoa-empire-mobile-v1'
const root = self.registration.scope
const gameFiles = ['','en.html','manifest.webmanifest','icon-192.png','apple-touch-icon.png','icon-512.png'].map(path=>root+path)
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(gameFiles)).then(()=>self.skipWaiting()))
})
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  // Serve the clean callback document. Never fetch or cache a URL containing a login ticket.
  if (url.origin+url.pathname === root+'icloud.html' && request.mode === 'navigate') {
    event.respondWith(fetch(root+'icloud.html',{cache:'no-store',referrerPolicy:'no-referrer',redirect:'error'}))
    return
  }
  if (url.searchParams.has('ckWebAuthToken') || url.searchParams.has('ckSession')) return
  url.search = ''
  const key = url.href === root+'index.html' ? root : url.href
  if (!gameFiles.includes(key)) return
  event.respondWith((async()=>{
    const cache = await caches.open(cacheName)
    const stored = await cache.match(key)
    if (stored && key!==root && key!==root+'en.html') return stored
    try {
      const fresh = await fetch(request)
      if (!fresh.ok && stored && fresh.status>=500) return stored
      if (fresh.ok && !fresh.redirected) await cache.put(key,fresh.clone()).catch(()=>{})
      return fresh
    } catch (error) {
      if (stored) return stored
      throw error
    }
  })())
})
