import { useCallback, useEffect, useSyncExternalStore } from 'react'

const DELAY_MS = 5500

// One store per caller-supplied `key`, module-level rather than React state,
// so the pending delete survives that key's own page unmounting/remounting
// (e.g. navigating away and back within the grace window) instead of a fresh
// hook instance losing track of it. Independent keys (routines vs exercises
// vs photos) don't interfere with each other's grace periods.
//
// All mutation happens inside these plain, key-addressed functions rather
// than on an object handed to a component's render/effect closures — that
// keeps the mutable singleton out of the compiler's view of "values used in
// an effect," which otherwise flags direct mutation of a render-scoped
// object reference.
const stores = new Map()

function getStore(key) {
  let store = stores.get(key)
  if (!store) {
    // `deleted` holds ids whose delete request is in flight or done. They stay
    // hidden for good (ids are never reused): a page reopened meanwhile may
    // have loaded the row before it went. `hidden` is the union, rebuilt on
    // every change so useSyncExternalStore sees a new snapshot.
    store = {
      pending: null,
      deleted: new Set(),
      hidden: new Set(),
      timeoutId: null,
      mountedCount: 0,
      listeners: new Set(),
    }
    stores.set(key, store)
  }
  return store
}

function notify(key) {
  const store = getStore(key)
  store.hidden = new Set([...(store.pending?.ids ?? []), ...store.deleted])
  store.listeners.forEach((listener) => listener())
}

async function runCommit(key, { ids, commit }, isClosing) {
  const store = getStore(key)
  ids.forEach((id) => store.deleted.add(id))
  notify(key)
  let failed = true
  try {
    failed = (await commit(isForeground(key), isClosing)) === false
  } finally {
    if (failed) {
      ids.forEach((id) => store.deleted.delete(id))
      notify(key)
    }
  }
}

function subscribe(key, listener) {
  const store = getStore(key)
  store.listeners.add(listener)
  return () => store.listeners.delete(listener)
}

function getHidden(key) {
  return getStore(key).hidden
}

function getMessage(key) {
  return getStore(key).pending?.message ?? ''
}

function mount(key) {
  getStore(key).mountedCount += 1
}

function unmount(key) {
  getStore(key).mountedCount -= 1
}

function isForeground(key) {
  return getStore(key).mountedCount > 0
}

function commitPending(key, isClosing = false) {
  const store = getStore(key)
  if (!store.pending) return
  clearTimeout(store.timeoutId)
  const staged = store.pending
  store.pending = null
  return runCommit(key, staged, isClosing)
}

// Once the app is hidden the phone may close it before the timer fires, and
// the "deleted" item would be back next time. So leaving the app ends the Undo.
// Resolves once they are done.
export function commitAll({ isClosing = false } = {}) {
  return Promise.allSettled([...stores.keys()].map((key) => commitPending(key, isClosing)))
}
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && commitAll({ isClosing: true }))
window.addEventListener('pagehide', () => commitAll({ isClosing: true }))

function stageDeleteFor(key, { ids, message, commit }) {
  const store = getStore(key)
  // A second delete staged before the first's grace period elapsed —
  // commit the earlier one immediately rather than losing track of it.
  commitPending(key)

  store.timeoutId = setTimeout(() => commitPending(key), DELAY_MS)

  store.pending = { ids, message, commit }
  notify(key)
}

function undoFor(key) {
  const store = getStore(key)
  if (!store.pending) return
  clearTimeout(store.timeoutId)
  store.pending = null
  notify(key)
}

// Backs an "Undo" toast. Most deletes were confirmed first (ConfirmModal), but
// deleting one set on Today is a single tap, so there Undo is the only way
// back. Nothing is actually removed from Supabase (or
// Storage) until DELAY_MS elapses with no Undo tap (or the app is hidden); `commit` is the caller's
// real delete logic, so a failure there still surfaces via the caller's own
// onError, just after the delay rather than immediately. It must resolve to
// false when the delete failed, which brings the items back.
//
// The pending timer always fires and commits the delete regardless of
// whether any page for this `key` is currently mounted — navigating away
// must never silently cancel a confirmed delete. `commit` is called with
// `isForeground` (whether a component for this `key` is currently mounted)
// so callers can skip surfacing errors through a page-level banner for a
// delete that finished while nobody was looking at this feature, and with
// `isClosing`: only requests sent before its first `await` are sure to go out.
export function useDeferredDelete(key) {
  useEffect(() => {
    mount(key)
    return () => unmount(key)
  }, [key])

  const subscribeToKey = useCallback((listener) => subscribe(key, listener), [key])
  const hidden = useSyncExternalStore(subscribeToKey, () => getHidden(key))
  const message = useSyncExternalStore(subscribeToKey, () => getMessage(key))

  return {
    isPending: (id) => hidden.has(id),
    message,
    stageDelete: (staged) => stageDeleteFor(key, staged),
    undo: () => undoFor(key),
  }
}
