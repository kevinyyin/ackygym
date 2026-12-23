import { useEffect, useState } from 'react'

// Goes up each time the app comes back to the screen. In a fetch effect's deps
// it picks up what another device logged meanwhile; iOS resumes without a reload.
export function useReopenCount() {
  const [count, setCount] = useState(0)
  useEffect(() => {
    const onChange = () => document.visibilityState === 'visible' && setCount((c) => c + 1)
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])
  return count
}
