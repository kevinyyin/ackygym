import Card from './Card'

// Takes a Skeleton's place when a first load fails (see useLoadRetry).
function LoadError({ what, onRetry }) {
  return (
    <Card className="flex flex-col items-center gap-1 px-4 py-6 text-center">
      <p className="text-[17px] font-semibold text-chalk">Couldn’t load {what}</p>
      <p className="text-[15px] text-chalk-dim">Check your connection.</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 h-11 rounded-full bg-surface-2 px-6 text-[15px] font-semibold text-chalk"
      >
        Try again
      </button>
    </Card>
  )
}

export default LoadError
