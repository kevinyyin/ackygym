import { supabase } from './supabaseClient'

// Has to be the same key as the edge function's VAPID_PUBLIC_KEY secret (see README).
const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY

export const pushSupported = 'serviceWorker' in navigator && 'PushManager' in window

export async function getPushSubscription() {
  if (!pushSupported) return null
  const registration = await navigator.serviceWorker.ready
  return registration.pushManager.getSubscription()
}

// Must be called from a tap: iOS only allows the permission prompt on a user gesture.
export async function enablePushReminders(userId) {
  if (!VAPID_PUBLIC_KEY) throw new Error('Reminders aren’t set up: VITE_VAPID_PUBLIC_KEY is missing.')
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new Error('Notifications are blocked — allow them for Ackygym in your phone settings.')
  }
  const registration = await navigator.serviceWorker.ready
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: VAPID_PUBLIC_KEY,
    }))
  const { endpoint, keys } = subscription.toJSON()
  const { error } = await supabase.from('push_subscriptions').upsert({
    endpoint,
    user_id: userId,
    p256dh: keys.p256dh,
    auth: keys.auth,
    time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  })
  if (error) {
    // Settings reads the subscription as "on", so an unsaved one can't stay.
    await subscription.unsubscribe().catch(() => {})
    throw error
  }
}

// Reminders follow the phone's time zone when you travel.
export async function updateReminderTimeZone() {
  const subscription = await getPushSubscription()
  if (!subscription) return
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  await supabase
    .from('push_subscriptions')
    .update({ time_zone: timeZone })
    .eq('endpoint', subscription.endpoint)
    .neq('time_zone', timeZone)
}

export async function disablePushReminders() {
  const subscription = await getPushSubscription()
  if (!subscription) return
  // The device first: that alone stops the reminders, even with the server out
  // of reach. The reminder job deletes a row left behind when its push bounces.
  const stopped = await subscription.unsubscribe().catch(() => false)
  const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
  if (error && !stopped) throw error
}
