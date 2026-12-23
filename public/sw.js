// Shows reminders sent by the creatine-reminder edge function, and keeps a copy
// of the app's own files so it opens without a connection. The network always
// comes first; the copy is only used when that fails. Data from Supabase is
// another origin and never passes through here.
const CACHE = 'app-files'

self.addEventListener('install', (event) => {
  self.skipWaiting()
  // Never blocks the install: reminders must work without the copy.
  event.waitUntil(
    fetch('/', { cache: 'no-store' })
      .then(storeApp)
      .catch(() => {}),
  )
})

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate') event.respondWith(openPage(event))
  else if (url.pathname.startsWith('/assets/')) event.respondWith(loadFile(request))
})

async function openPage(event) {
  try {
    const page = await fetch(event.request)
    if (page.status >= 500) throw new Error('server error')
    if (page.ok) event.waitUntil(storeApp(page.clone()).catch(() => {}))
    return page
  } catch (error) {
    const copy = await caches.match('/')
    if (copy) return copy
    throw error
  }
}

async function loadFile(request) {
  const file = await fetch(request).catch(() => null)
  if (file && isFile(file)) return file
  return (await caches.match(request.url)) ?? file ?? Response.error()
}

// A file that a newer deploy replaced is answered with the page itself (vercel.json).
const isFile = (response) => response.ok && !response.headers.get('content-type')?.includes('text/html')

// Stores this page with every file of its build, all or nothing: the page goes
// in last, so a connection lost halfway leaves the previous copy working. Then
// drops the files of older builds.
async function storeApp(page) {
  if (isFile(page)) return
  const manifest = await (await fetch('/asset-manifest.json', { cache: 'no-store' })).json()
  const parts = Object.values(manifest)
  // Mid-deploy the page and the manifest can be from different builds; the next opening stores it.
  const html = await page.clone().text()
  if (!parts.some((part) => part.isEntry && html.includes(part.file))) return

  const files = new Set(parts.flatMap((part) => [part.file, ...(part.css ?? []), ...(part.assets ?? [])]).map((f) => `/${f}`))
  const cache = await caches.open(CACHE)
  const stored = (await cache.keys()).map((request) => new URL(request.url).pathname)
  await Promise.all(
    [...files]
      .filter((path) => !stored.includes(path))
      .map(async (path) => {
        const file = await fetch(path)
        if (!isFile(file)) throw new Error(`missing ${path}`)
        await cache.put(path, file)
      }),
  )
  await cache.put('/', page)
  await Promise.all(stored.filter((path) => path !== '/' && !files.has(path)).map((path) => cache.delete(path)))
}

self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : {}
  event.waitUntil(
    self.registration.showNotification(data.title ?? 'Ackygym', {
      body: data.body,
      icon: '/icon-192.png',
      // Same tag so each hourly nag replaces the last instead of stacking.
      tag: data.tag,
      renotify: Boolean(data.tag),
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) =>
      windows.length > 0 ? windows[0].focus() : self.clients.openWindow('/'),
    ),
  )
})
