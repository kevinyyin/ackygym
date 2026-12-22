import { useState } from 'react'
import Sheet from './Sheet'
import Button from './Button'
import { NoteIcon, PencilIcon, RepeatIcon, TrashIcon } from './icons'
import { isValidSet } from './validation'
import { toDisplayWeight, toStorageWeightKg } from './weightUnits'

const FIELD =
  'w-full min-w-0 rounded-field bg-surface-2 px-4 text-chalk placeholder:text-chalk-dim focus:ring-2 focus:ring-blue-500 focus:outline-none'

// Everything you can do to one of your own sets from Today. `target` is
// { set, number }; the caller keeps it after closing so the exit animation
// still has something to show.
function SetActionsSheet({ open, target, openCount, weightUnit, onClose, onRepeat, onEdit, onSaveNote, onDelete }) {
  const set = target?.set
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={set && `${toDisplayWeight(set.weight, weightUnit)} ${weightUnit} × ${set.reps}`}
      subtitle={set && `${set.exercises.name}, set ${target.number}`}
    >
      {set && (
        <SetActions
          // Fresh each time: reopened mid-close, the last form would still be up.
          key={openCount}
          set={set}
          weightUnit={weightUnit}
          onRepeat={() => (onClose(), onRepeat(set))}
          onEdit={(values) => (onClose(), onEdit(set, values))}
          onSaveNote={(note) => (onClose(), onSaveNote(set.id, note))}
          onDelete={() => (onClose(), onDelete(set))}
        />
      )}
    </Sheet>
  )
}

function SetActions({ set, weightUnit, onRepeat, onEdit, onSaveNote, onDelete }) {
  const initialWeight = String(toDisplayWeight(set.weight, weightUnit))
  const [view, setView] = useState('menu')
  const [weight, setWeight] = useState(initialWeight)
  const [reps, setReps] = useState(String(set.reps))
  const [note, setNote] = useState(set.note ?? '')

  function handleEdit(e) {
    e.preventDefault()
    if (!isValidSet({ weight, reps })) return
    onEdit({
      // An untouched weight keeps its stored value: a trip through the rounded
      // display unit would shift it slightly, enough to fake a PR.
      weight: weight === initialWeight ? set.weight : toStorageWeightKg(weight, weightUnit),
      reps: Number(reps),
    })
  }

  return (
    <>
      {view === 'menu' && (
        <div className="divide-y divide-line overflow-hidden rounded-field bg-surface-2 pl-4">
          <Action icon={RepeatIcon} onClick={onRepeat}>Log it again</Action>
          <Action icon={PencilIcon} onClick={() => setView('edit')}>Edit weight and reps</Action>
          <Action icon={NoteIcon} onClick={() => setView('note')}>{set.note ? 'Edit note' : 'Add a note'}</Action>
          <Action icon={TrashIcon} danger onClick={onDelete}>Delete set</Action>
        </div>
      )}
      {view === 'edit' && (
        <form onSubmit={handleEdit} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-caption text-chalk-dim">
              Weight ({weightUnit})
              <input
                autoFocus
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                required
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                className={`${FIELD} h-14 text-[22px] font-semibold tabular-nums`}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-caption text-chalk-dim">
              Reps
              <input
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                required
                value={reps}
                onChange={(e) => setReps(e.target.value)}
                className={`${FIELD} h-14 text-[22px] font-semibold tabular-nums`}
              />
            </label>
          </div>
          <Button type="submit" variant="accent" disabled={weight === '' || !isValidSet({ weight, reps })}>
            Save set
          </Button>
        </form>
      )}
      {view === 'note' && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            onSaveNote(note)
          }}
          className="flex flex-col gap-4"
        >
          <input
            autoFocus
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Add a note"
            aria-label="Note"
            autoComplete="off"
            className={`${FIELD} h-12 text-base`}
          />
          <Button type="submit" variant="accent">
            Save note
          </Button>
        </form>
      )}
    </>
  )
}

function Action({ icon: Icon, danger = false, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-12 w-full items-center gap-3 pr-4 text-left text-base active:opacity-60 ${danger ? 'text-danger' : 'text-chalk'}`}
    >
      <Icon className={`h-5 w-5 shrink-0 ${danger ? '' : 'text-blue-400'}`} aria-hidden="true" />
      {children}
    </button>
  )
}

export default SetActionsSheet
