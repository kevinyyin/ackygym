import { useEffect, useId } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useDragControls } from 'motion/react'
import { useModalFocusTrap } from './useModalFocusTrap'
import { smooth } from './motionPresets'
import { CloseIcon } from './icons'

// Open sheets in opening order. Sheets nest (e.g. WorkoutDayModal opens a
// ConfirmModal on top of itself), so only the topmost may act on Escape —
// otherwise one keypress closes both — and the background stays receded
// until the last one closes (index.css keys the scale-down off
// data-sheet-open).
const openSheetStack = []

function useSheetStack(open, onClose, id) {
  // Membership is keyed on `open` alone: re-running it whenever the caller
  // passes a fresh onClose would move this sheet to the top of the stack.
  useEffect(() => {
    if (!open) return
    openSheetStack.push(id)
    document.documentElement.setAttribute('data-sheet-open', '')
    return () => {
      openSheetStack.splice(openSheetStack.indexOf(id), 1)
      if (openSheetStack.length === 0) document.documentElement.removeAttribute('data-sheet-open')
    }
  }, [open, id])

  useEffect(() => {
    if (!open) return
    function handleKeyDown(e) {
      if (e.key === 'Escape' && openSheetStack.at(-1) === id) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose, id])
}

const DISMISS_DISTANCE_RATIO = 0.3
const DISMISS_VELOCITY = 500

// Always render this (with open={false} when closed) rather than returning
// null from the caller — AnimatePresence needs the element to stay in the
// tree to play the exit, and it keeps the last-rendered children for it.
function Sheet({ open, onClose, title, subtitle, size = 'auto', children }) {
  const titleId = useId()
  const dragControls = useDragControls()
  const containerRef = useModalFocusTrap(open)
  useSheetStack(open, onClose, titleId)

  function handleDragEnd(_event, info) {
    const height = containerRef.current?.offsetHeight ?? 0
    if (info.offset.y > height * DISMISS_DISTANCE_RATIO || info.velocity.y > DISMISS_VELOCITY) {
      onClose()
    }
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <div key="sheet" className="fixed inset-x-0 top-[var(--vv-top,0px)] z-40 flex h-[var(--vv-height,100%)] items-end justify-center">
          <motion.div
            aria-hidden="true"
            className="absolute inset-0 bg-black/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={smooth}
            onClick={onClose}
          />
          <motion.div
            ref={containerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            aria-label={title ? undefined : 'Dialog'}
            tabIndex={-1}
            className={`relative flex w-full max-w-md flex-col rounded-t-card bg-surface pb-[env(safe-area-inset-bottom)] text-chalk shadow-[0_-20px_60px_var(--shadow-tint)] focus:outline-none ${
              size === 'large' ? 'h-[92%]' : 'max-h-[92%]'
            }`}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={smooth}
            drag="y"
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.7 }}
            onDragEnd={handleDragEnd}
          >
            {/* Only this header starts a drag, so scrolling the body never
                gets hijacked into a dismiss. */}
            <div
              className="shrink-0 cursor-grab touch-none px-5 pt-2 pb-3 active:cursor-grabbing"
              onPointerDown={(e) => dragControls.start(e)}
            >
              <div className="mx-auto h-1.5 w-10 rounded-full bg-chalk-dim/40" />
              <div className="mt-3 flex min-h-8 items-center justify-between gap-3">
                {title ? (
                  <div className="min-w-0">
                    <h2 id={titleId} className="truncate text-headline">
                      {title}
                    </h2>
                    {subtitle && <p className="truncate text-caption text-chalk-dim">{subtitle}</p>}
                  </div>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-chalk-dim after:absolute after:-inset-1.5 after:content-['']"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  )
}

export default Sheet
