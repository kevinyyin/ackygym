import { useEffect, useState } from 'react'
import Sheet from './Sheet'
import { supabase, hasStoredLogin } from './supabaseClient'
import {
  pushSupported,
  getPushSubscription,
  enablePushReminders,
  disablePushReminders,
} from './pushReminders'
import { TOGGLEABLE_CARDS } from './cardVisibility'
import ConfirmDeleteButton from './ConfirmDeleteButton'
import Switch from './Switch'
import { REST_PRESETS } from './useRestTimer'
import { commitAll } from './useDeferredDelete'

const WATER_MODES = [
  { key: 'volume', label: 'Volume' },
  { key: 'bottles', label: 'Bottles' },
]

const THEMES = [
  { key: 'dark', label: 'Dark' },
  { key: 'light', label: 'Light' },
]

const WEIGHT_UNITS = [
  { key: 'kg', label: 'kg' },
  { key: 'lb', label: 'lb' },
]

// Right-aligned like a value, but a real control: tap the row to change it.
const VALUE =
  'min-w-0 flex-1 rounded-md bg-transparent py-1 text-right text-base text-chalk-dim placeholder:text-chalk-dim focus:text-chalk focus:outline-none'

function SettingsModal({
  open,
  visibility,
  onToggle,
  waterSettings,
  onWaterSettingsChange,
  weightUnit,
  onWeightUnitChange,
  autoRest,
  onAutoRestChange,
  restDuration,
  onRestDurationChange,
  onClose,
  profile,
  userId,
  onProfileSaved,
  onError,
  theme,
  onThemeChange,
}) {
  const [username, setUsername] = useState('')
  const [usernameStatus, setUsernameStatus] = useState('')
  const [bottleSizeInput, setBottleSizeInput] = useState(String(waterSettings.bottleSizeMl))
  const [goalInput, setGoalInput] = useState(String(waterSettings.goalMl))
  const [wasOpen, setWasOpen] = useState(open)

  // Re-seed the inputs from current values each time the modal opens (state
  // adjustment during render, per React's guidance — not an effect — since
  // this component stays mounted and just returns null while closed).
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setUsername(profile?.username ?? '')
      setUsernameStatus('')
      setBottleSizeInput(String(waterSettings.bottleSizeMl))
      setGoalInput(String(waterSettings.goalMl))
    }
  }

  // Saves when you leave the field, not per keystroke: clearing "2000" passes
  // through 2. A cleared or invalid number goes back to the one in use.
  function saveWaterNumber(key, setInput, value) {
    const numeric = Number(value)
    const valid = Number.isFinite(numeric) && numeric > 0
    if (valid) onWaterSettingsChange({ [key]: numeric })
    setInput(String(valid ? numeric : waterSettings[key]))
  }

  // Saves when you leave the field, which closing the sheet also does.
  async function handleSaveUsername() {
    const trimmed = username.trim()
    if (!trimmed || trimmed === (profile?.username ?? '')) {
      setUsername(profile?.username ?? '')
      return
    }

    onError('')
    const { error } = await supabase.from('profiles').update({ username: trimmed }).eq('id', userId)

    if (error) {
      onError(error.code === '23505' ? 'That username is already taken.' : error.message)
      return
    }
    setUsername(trimmed)
    setUsernameStatus('Username saved.')
    onProfileSaved()
  }

  // Reminders belong to this device, so they'd keep coming after sign-out.
  // A delete still waiting out its Undo can't be sent once signed out either.
  // Best effort: a failure or a stalled service worker mustn't block signing out.
  // This device only: the default scope signs out your other devices too.
  async function handleSignOut() {
    onError('')
    await Promise.race([
      Promise.all([commitAll(), disablePushReminders().catch(() => {})]),
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ])
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    // Signed out all the same if only the server couldn't be told.
    if (error && hasStoredLogin()) onError(error.message)
  }

  return (
    <Sheet open={open} onClose={onClose} title="Settings" size="large">
      <Group title="Profile">
        <Row label="Username">
          <input
            type="text"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value)
              setUsernameStatus('')
            }}
            onBlur={handleSaveUsername}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            placeholder="Set a username"
            autoComplete="off"
            enterKeyHint="done"
            className={VALUE}
          />
        </Row>
        <SelectRow label="Theme" value={theme} options={THEMES} onChange={onThemeChange} />
        <SelectRow label="Weight unit" value={weightUnit} options={WEIGHT_UNITS} onChange={onWeightUnitChange} />
      </Group>
      <p role="status" className="px-1 pt-1.5 text-caption text-chalk-dim empty:hidden">
        {usernameStatus}
      </p>

      <Group title="Visible cards">
        {TOGGLEABLE_CARDS.map((card) => (
          <Row key={card.key} label={card.label}>
            <Switch checked={visibility[card.key]} onChange={() => onToggle(card.key)} />
          </Row>
        ))}
      </Group>

      <Group title="Workout">
        <Row label="Start rest timer after a set">
          <Switch checked={autoRest} onChange={(e) => onAutoRestChange(e.target.checked)} />
        </Row>
        <SelectRow
          label="Rest length"
          value={restDuration}
          // A custom length set from the timer sheet isn't a preset, so it's added to stay selectable.
          options={[
            ...(REST_PRESETS.some((p) => p.seconds === restDuration)
              ? []
              : [{ key: restDuration, label: `${restDuration}s` }]),
            ...REST_PRESETS.map((p) => ({ key: p.seconds, label: p.label })),
          ]}
          onChange={(value) => onRestDurationChange(Number(value))}
        />
        <CreatineReminderToggle userId={userId} cardVisible={visibility.creatine} onError={onError} />
      </Group>

      <Group title="Water">
        <SelectRow
          label="Display as"
          value={waterSettings.mode}
          options={WATER_MODES}
          onChange={(mode) => onWaterSettingsChange({ mode })}
        />
        <Row label="Daily goal">
          <input
            type="number"
            inputMode="numeric"
            min="1"
            value={goalInput}
            onChange={(e) => setGoalInput(e.target.value)}
            onBlur={() => saveWaterNumber('goalMl', setGoalInput, goalInput)}
            className={`${VALUE} tabular-nums`}
          />
          <span className="-ml-2 text-chalk-dim">ml</span>
        </Row>
        {waterSettings.mode === 'bottles' && (
          <Row label="Bottle size">
            <input
              type="number"
              inputMode="numeric"
              min="1"
              value={bottleSizeInput}
              onChange={(e) => setBottleSizeInput(e.target.value)}
              onBlur={() => saveWaterNumber('bottleSizeMl', setBottleSizeInput, bottleSizeInput)}
              className={`${VALUE} tabular-nums`}
            />
            <span className="-ml-2 text-chalk-dim">ml</span>
          </Row>
        )}
      </Group>

      <ConfirmDeleteButton
        onConfirm={handleSignOut}
        idleLabel="Sign out"
        armedLabel="Tap again to sign out"
        children="Sign out"
        armedChildren="Tap again to sign out"
        danger={false}
        className="mt-4 h-12 rounded-full px-4 text-base font-medium"
        idleClassName="text-blue-400 active:text-blue-300"
      />
    </Sheet>
  )
}

function Group({ title, children }) {
  return (
    <section className="mt-6 first:mt-1">
      <h3 className="px-1 pb-2 text-caption text-chalk-dim">{title}</h3>
      <div className="divide-y divide-line overflow-hidden rounded-field bg-surface-2 pl-4">{children}</div>
    </section>
  )
}

function Row({ label, hint, children }) {
  return (
    <label className="flex min-h-12 items-center justify-between gap-3 py-1.5 pr-4 text-base text-chalk">
      <span className="shrink-0">
        {label}
        {hint && <span className="block text-caption text-chalk-dim">{hint}</span>}
      </span>
      {children}
    </label>
  )
}

function SelectRow({ label, value, options, onChange }) {
  return (
    <Row label={label}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${VALUE} cursor-pointer appearance-none [text-align-last:right]`}
      >
        {options.map((option) => (
          <option key={option.key} value={option.key}>
            {option.label}
          </option>
        ))}
      </select>
    </Row>
  )
}

// Per-device: each phone subscribes separately, so the switch reflects this browser.
function CreatineReminderToggle({ userId, cardVisible, onError }) {
  const [enabled, setEnabled] = useState(false)
  const [busy, setBusy] = useState(true)

  useEffect(() => {
    getPushSubscription()
      .then((subscription) => setEnabled(Boolean(subscription)))
      .finally(() => setBusy(false))
  }, [])

  // With the card hidden there's nowhere to log creatine, so nothing would stop the reminders.
  useEffect(() => {
    if (cardVisible || !enabled) return
    disablePushReminders().then(
      () => setEnabled(false),
      (error) => onError(error.message)
    )
  }, [cardVisible, enabled, onError])

  async function handleChange() {
    onError('')
    setBusy(true)
    try {
      if (enabled) await disablePushReminders()
      else await enablePushReminders(userId)
      setEnabled(!enabled)
    } catch (error) {
      onError(error.message)
    } finally {
      setBusy(false)
    }
  }

  if (!pushSupported) {
    return (
      <p className="py-3 pr-4 text-[15px] text-chalk-dim">
        To get creatine reminders on iPhone, open Ackygym from your Home Screen (Share → Add to Home
        Screen).
      </p>
    )
  }

  return (
    <Row
      label="Creatine reminders"
      hint={cardVisible ? 'From 10am, hourly until logged' : 'Turn on the Creatine card first'}
    >
      <Switch checked={enabled} disabled={busy || (!cardVisible && !enabled)} onChange={handleChange} />
    </Row>
  )
}

export default SettingsModal
