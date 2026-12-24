// Run: node src/sw.check.js
// Runs public/sw.js against a pretend browser cache and server.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const ORIGIN = 'https://app.test'
const path = (key) => new URL(key.url ?? key, ORIGIN).pathname

function start() {
  const store = new Map()
  const cache = {
    keys: async () => [...store.keys()].map((p) => ({ url: ORIGIN + p })),
    put: async (key, response) => void store.set(path(key), response),
    delete: async (key) => store.delete(path(key)),
  }
  const world = { online: true, slowMs: 0, files: {} }
  const handlers = {}
  const context = vm.createContext({
    URL, Response, Error, Set, Promise,
    // The 4 seconds a page may take, in short.
    setTimeout: (fn) => setTimeout(fn, 30),
    self: { addEventListener: (type, fn) => (handlers[type] = fn), location: { origin: ORIGIN }, skipWaiting() {}, clients: {} },
    caches: { open: async () => cache, match: async (key) => store.get(path(key))?.clone() },
    fetch: async (key) => {
      if (!world.online) throw new TypeError('Failed to fetch')
      if (world.slowMs) await new Promise((resolve) => setTimeout(resolve, world.slowMs))
      const file = world.files[path(key)]
      // As vercel.json does: anything unknown is answered with the page.
      return new Response(file ?? world.files['/'], { headers: { 'content-type': file && path(key) !== '/' ? 'text/plain' : 'text/html' } })
    },
  })
  vm.runInContext(fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), context)

  async function request(url, { method = 'GET', mode = 'cors' } = {}) {
    let answer
    const work = []
    handlers.fetch({
      request: { url: new URL(url, ORIGIN).href, method, mode },
      respondWith: (promise) => (answer = promise),
      waitUntil: (promise) => work.push(promise),
    })
    if (!answer) return null
    const text = await (await answer).text()
    await Promise.all(work)
    return text
  }
  return { world, store, handlers, open: (p = '/') => request(p, { mode: 'navigate' }), request }
}

const deploy = (name, extra = {}) => ({
  '/': `<script src="/assets/${name}.js">`,
  [`/assets/${name}.js`]: `code ${name}`,
  [`/assets/${name}-page.js`]: `page ${name}`,
  [`/assets/${name}.css`]: `css ${name}`,
  '/asset-manifest.json': JSON.stringify({
    'index.html': { file: `assets/${name}.js`, isEntry: true, css: [`assets/${name}.css`] },
    'src/Page.jsx': { file: `assets/${name}-page.js` },
  }),
  ...extra,
})
const files = (name) => ['/', `/assets/${name}-page.js`, `/assets/${name}.css`, `/assets/${name}.js`]

const app = start()
app.world.files = deploy('one')
await app.open('/train')
assert.deepEqual([...app.store.keys()].sort(), files('one'), 'one opening stores every file')

app.world.online = false
assert.match(await app.open('/body'), /one\.js/, 'opens offline, on any page')
assert.equal(await app.request('/assets/one-page.js'), 'page one', 'and so do the other tabs')

app.world.online = true
app.world.files = deploy('two')
assert.match(await app.open(), /two\.js/, 'a new deploy is used at once')
assert.deepEqual([...app.store.keys()].sort(), files('two'), 'and the old files are gone')

// A deploy whose files don't all arrive leaves the previous copy whole.
app.world.files = deploy('three', { '/assets/three-page.js': undefined })
assert.match(await app.open(), /three\.js/)
app.world.online = false
assert.match(await app.open(), /two\.js/)
assert.equal(await app.request('/assets/two.js'), 'code two')

// Opening the list of files itself doesn't store it as the page.
app.world.online = true
app.world.files = deploy('two')
await app.open('/asset-manifest.json')
app.world.online = false
assert.match(await app.open(), /^<script/)

// Page and manifest from different builds are never stored together.
app.world.online = true
app.world.files = { ...deploy('four'), '/asset-manifest.json': deploy('five')['/asset-manifest.json'] }
await app.open()
app.world.online = false
assert.match(await app.open(), /two\.js/)

// A connection that hangs: the copy opens, and the late page is stored for next time.
app.world.online = true
app.world.files = deploy('six')
app.world.slowMs = 90
assert.match(await app.open(), /two\.js/)
assert.equal(await app.request('/assets/two-page.js'), 'page two', 'the copy on screen can still open its tabs')
app.world.slowMs = 0
assert.match(await app.open(), /six\.js/)
assert.deepEqual([...app.store.keys()].sort(), files('six'), 'and its files go once the new one opens in time')
const fresh = start()
fresh.world.files = deploy('six')
fresh.world.slowMs = 90
assert.match(await fresh.open(), /six\.js/, 'without a copy it waits')

for (const [url, options] of [
  ['https://db.supabase.test/rest/v1/sets', {}],
  ['https://db.supabase.test/assets/x.js', {}],
  ['/assets/one.js', { method: 'POST' }],
  ['/manifest.json', {}],
]) {
  assert.equal(await app.request(url, options), null, `${url} is left alone`)
}
assert.ok(app.handlers.push && app.handlers.notificationclick, 'reminders are still handled')

console.log('sw: ok')
