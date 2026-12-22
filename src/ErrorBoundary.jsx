import { Component } from 'react'

// Without one, any render error or a page file that won't download (offline, or
// replaced by a new deploy) blanks the whole app. A full reload is the only fix
// for the latter: lazy() remembers the failed import.
class ErrorBoundary extends Component {
  state = { crashed: false }

  static getDerivedStateFromError() {
    return { crashed: true }
  }

  render() {
    if (!this.state.crashed) return this.props.children
    return (
      <div role="alert" className="flex flex-col items-center gap-3 px-6 py-16 text-center">
        <p className="text-title text-chalk">This page didn’t open</p>
        <p className="text-[15px] text-chalk-dim">Check your connection, then reload to get the latest version.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-3 h-11 rounded-full bg-chalk px-6 text-[15px] font-semibold text-ink"
        >
          Reload
        </button>
      </div>
    )
  }
}

export default ErrorBoundary
