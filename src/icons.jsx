function BaseIcon(props) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    />
  )
}

export function GridIcon(props) {
  return (
    <BaseIcon {...props}>
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <rect x="13" y="3" width="8" height="8" rx="1.5" />
      <rect x="3" y="13" width="8" height="8" rx="1.5" />
      <rect x="13" y="13" width="8" height="8" rx="1.5" />
    </BaseIcon>
  )
}

export function CalendarIcon(props) {
  return (
    <BaseIcon {...props}>
      <rect x="3" y="5" width="18" height="16" rx="1.5" />
      <path d="M8 3v4M16 3v4M3 10h18" />
    </BaseIcon>
  )
}

export function BarbellIcon(props) {
  return (
    <BaseIcon {...props}>
      <path d="M3 9v6M6 7v10M18 7v10M21 9v6" strokeWidth="2.5" />
      <path d="M6 12h12" strokeWidth="3.5" />
    </BaseIcon>
  )
}

export function ScaleIcon(props) {
  return (
    <BaseIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3.25" fill="currentColor" stroke="none" />
    </BaseIcon>
  )
}

export function TimerIcon(props) {
  return (
    <BaseIcon {...props}>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l3 2" />
      <path d="M9 2h6" />
    </BaseIcon>
  )
}

export function FlameIcon(props) {
  return (
    <BaseIcon {...props}>
      <path d="M12 2c1 3-2 4.5-2 7a2 2 0 0 0 4 0c1.5 1.5 2 3.5 2 5a6 6 0 0 1-12 0c0-4 3-7 3-9 0-1 1.5-2.5 1.5-3 1.5 1 1.5 0 1.5 0Z" />
    </BaseIcon>
  )
}

export function CameraIcon(props) {
  return (
    <BaseIcon {...props}>
      <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
      <circle cx="12" cy="13.5" r="3.5" />
    </BaseIcon>
  )
}

export function MedalIcon(props) {
  return (
    <BaseIcon {...props}>
      <path d="M8.5 3L11 9M15.5 3L13 9" />
      <circle cx="12" cy="15" r="6" />
      <circle cx="12" cy="15" r="2.25" fill="currentColor" stroke="none" />
    </BaseIcon>
  )
}

export function TrophyIcon(props) {
  return (
    <BaseIcon {...props}>
      <path d="M7 4h10v4a5 5 0 0 1-10 0V4Z" />
      <path d="M7 5H4.5A2.5 2.5 0 0 0 7 9.5" />
      <path d="M17 5h2.5A2.5 2.5 0 0 1 17 9.5" />
      <path d="M12 13v3.5" />
      <path d="M9 20.5h6" />
      <path d="M9.5 17h5l.5 3.5h-6Z" />
    </BaseIcon>
  )
}

export function NoteIcon(props) {
  return (
    <BaseIcon {...props}>
      <path d="M6 3h9l4 4v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" />
      <path d="M14 3v5h5" />
      <path d="M8 13h8M8 17h5" />
    </BaseIcon>
  )
}

export function GripIcon(props) {
  return (
    <BaseIcon {...props} strokeWidth="0" fill="currentColor">
      <circle cx="9" cy="6" r="1.5" />
      <circle cx="15" cy="6" r="1.5" />
      <circle cx="9" cy="12" r="1.5" />
      <circle cx="15" cy="12" r="1.5" />
      <circle cx="9" cy="18" r="1.5" />
      <circle cx="15" cy="18" r="1.5" />
    </BaseIcon>
  )
}

export function ChevronLeftIcon(props) {
  return (
    <BaseIcon strokeWidth="2.5" {...props}>
      <path d="M15 18l-6-6 6-6" />
    </BaseIcon>
  )
}

export function ChevronRightIcon(props) {
  return (
    <BaseIcon strokeWidth="2.5" {...props}>
      <path d="M9 18l6-6-6-6" />
    </BaseIcon>
  )
}

export function CloseIcon(props) {
  return (
    <BaseIcon {...props}>
      <path d="M6 6l12 12M18 6L6 18" />
    </BaseIcon>
  )
}

export function MoreIcon(props) {
  return (
    <BaseIcon {...props}>
      <circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none" />
    </BaseIcon>
  )
}

export function PlusIcon(props) {
  return (
    <BaseIcon {...props}>
      <path d="M12 5v14M5 12h14" />
    </BaseIcon>
  )
}

export function CheckIcon(props) {
  return (
    <BaseIcon {...props}>
      <path d="M5 12.5l4.5 4.5L19 7" />
    </BaseIcon>
  )
}

export function RepeatIcon(props) {
  return (
    <BaseIcon {...props}>
      <path d="M4 12a8 8 0 0 1 14-5.3M20 6v5h-5" />
      <path d="M20 12a8 8 0 0 1-14 5.3M4 18v-5h5" />
    </BaseIcon>
  )
}

export function PencilIcon(props) {
  return (
    <BaseIcon {...props}>
      <path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19 4 20Z" />
      <path d="M14 6.5l3.5 3.5" />
    </BaseIcon>
  )
}

export function TrashIcon(props) {
  return (
    <BaseIcon {...props}>
      <path d="M4 7h16M9.5 7V4.5h5V7" />
      <path d="M6 7l1 13h10l1-13M10 11v5.5M14 11v5.5" />
    </BaseIcon>
  )
}

export function SlidersIcon(props) {
  return (
    <BaseIcon {...props}>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </BaseIcon>
  )
}

export function LockIcon(props) {
  return (
    <BaseIcon {...props}>
      <rect x="5" y="11" width="14" height="9.5" rx="2" />
      <path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
    </BaseIcon>
  )
}

export function PeopleIcon(props) {
  return (
    <BaseIcon {...props}>
      <circle cx="9" cy="8.5" r="3.25" />
      <path d="M3.5 19.5c.6-3 2.9-4.75 5.5-4.75s4.9 1.75 5.5 4.75" />
      <path d="M15.5 5.6a3.25 3.25 0 0 1 0 5.8M17.5 14.9c1.6.6 2.7 2.2 3 4.6" />
    </BaseIcon>
  )
}
