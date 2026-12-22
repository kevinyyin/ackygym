import { Outlet, useLocation } from 'react-router-dom'
import SegmentedControl from './SegmentedControl'
import ErrorBoundary from './ErrorBoundary'

function TabSection({ segments, layoutId }) {
  const { pathname } = useLocation()
  return (
    <div className="flex flex-col gap-4">
      <SegmentedControl segments={segments} layoutId={layoutId} />
      <ErrorBoundary key={pathname}>
        <Outlet />
      </ErrorBoundary>
    </div>
  )
}

export default TabSection
