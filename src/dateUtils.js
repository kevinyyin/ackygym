export function toDateString(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getTodayDateString() {
  return toDateString(new Date())
}

export function msUntilMidnight(now) {
  return new Date(now).setHours(24, 0, 0, 0) - now
}

export function getDateDaysAgoString(daysAgo) {
  const date = new Date()
  date.setDate(date.getDate() - daysAgo)
  return toDateString(date)
}

export function formatDate(dateStr, { year = false } = {}) {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(year ? { year: 'numeric' } : {}),
  })
}

// The year only when it isn't this one.
export function formatRecentDate(dateStr) {
  return formatDate(dateStr, { year: !dateStr.startsWith(`${new Date().getFullYear()}-`) })
}
